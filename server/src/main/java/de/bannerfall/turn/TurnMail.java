package de.bannerfall.turn;

import de.bannerfall.notify.GameNotification;
import de.bannerfall.notify.PlayerNotification;
import java.util.Set;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Holds back what a running turn has to say (02-game-rules §35.4): hundreds of notifications within
 * a second or two. They are kept as notes in the transaction of what they tell about, so a crash
 * loses none, and end up in the {@link TurnSummaries turn summary}; the players get one {@code
 * TURN_DONE}.
 *
 * <p>Only what the turn itself causes, told apart by its thread: a message sent by a player
 * meanwhile goes out as always.
 */
@Component
public class TurnMail {

    private final JdbcClient jdbc;
    private final TurnStore turns;
    private final JsonMapper json;

    private volatile Thread turnThread;
    private volatile Set<Long> humans = Set.of();

    TurnMail(JdbcClient jdbc, TurnStore turns, JsonMapper json) {
        this.jdbc = jdbc;
        this.turns = turns;
        this.json = json;
    }

    /** From now on what this thread publishes is held back. */
    void hold(Set<Long> humanIds) {
        humans = humanIds;
        turnThread = Thread.currentThread();
    }

    void release() {
        turnThread = null;
    }

    /** Whether the notification must not be sent, neither live nor as a push. */
    public boolean holds(GameNotification notification) {
        return Thread.currentThread() == turnThread
                && !(notification instanceof GameNotification.TurnRuns
                        || notification instanceof GameNotification.TurnDone
                        || notification instanceof GameNotification.WorldEnded);
    }

    /**
     * Not {@code @Transactional}: it runs inside the caller's transaction, and a failure must not
     * mark that for rollback on its way out.
     */
    @EventListener
    void on(PlayerNotification event) {
        if (!holds(event.notification())
                || !told(event.notification())
                || !humans.contains(event.playerId())) {
            return;
        }
        jdbc.sql(
                        """
                        insert into turn_note (turn, player_id, kind, data)
                        values (:turn, :player, 'EVENT', cast(:data as jsonb))
                        """)
                .param("turn", turns.current().number())
                .param("player", event.playerId())
                .param(
                        "data",
                        json.writerFor(GameNotification.class)
                                .writeValueAsString(event.notification()))
                .update();
    }

    /**
     * Whether the summary tells it. Left out: hints that only make a page load again, and what the
     * summary reads from the world as it is after the turn (attacks on the way).
     */
    private static boolean told(GameNotification notification) {
        return switch (notification) {
            case GameNotification.VillageUpdated ignored -> false;
            case GameNotification.IncomingAttack ignored -> false;
            case GameNotification.GuildChanged ignored -> false;
            case GameNotification.HelpRequestsChanged ignored -> false;
            case GameNotification.WorldTimeMoved ignored -> false;
            case GameNotification.WorldOpened ignored -> false;
            default -> true;
        };
    }
}
