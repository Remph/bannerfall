package de.bannerfall.turn;

import de.bannerfall.common.GameClock;
import de.bannerfall.rules.Turns;
import jakarta.annotation.PostConstruct;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.UnaryOperator;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * The {@link TurnState} of the world, cached, and what follows from it: where the {@link GameClock}
 * stands. A change is seen by everybody once its transaction has committed. Knows nothing of the
 * world's settings, so {@code WorldService} and everything above it can ask.
 */
@Component
public class TurnStore {

    /** Later than any order: outside a world in turns nothing is hidden. */
    private static final Instant NOTHING_HIDDEN = Instant.parse("9999-01-01T00:00:00Z");

    private final JdbcClient jdbc;
    private final GameClock clock;

    private volatile TurnState state;

    /** Numbers the changes in the order the row was written, taken while it is locked. */
    private final AtomicLong changes = new AtomicLong();

    /** The number of the change {@link #state} came with. */
    private long applied;

    TurnStore(JdbcClient jdbc, GameClock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** Reads the row again and sets the game's clock (the start; tests after changing the row). */
    @PostConstruct
    public void reload() {
        TurnState stored = read("");
        apply(stored, changes.incrementAndGet());
        clock.standAt(stored.gameNow());
    }

    public TurnState current() {
        return state;
    }

    /** Whether a round in turns has begun: the world opened as one. It may have ended since. */
    public boolean active() {
        return state.gameNow() != null;
    }

    /**
     * What others see of an order (02-game-rules §35.3): a foreign movement or transport is shown
     * only if it left before this moment. The orders of the turn being planned leave exactly now.
     */
    public Instant visibleBefore() {
        return active() ? clock.instant() : NOTHING_HIDDEN;
    }

    /**
     * Whether an attack sent at {@code now} needs a day more, so its target sees it for a turn
     * (§35.5).
     */
    public boolean landsUnseen(Instant now, Instant arriveAt) {
        return active() && Turns.landsUnseen(state.gameNow(), now, arriveAt);
    }

    /**
     * The world opens: the game's time stands at {@code now}, for the rest of this transaction
     * already. What it creates would otherwise be dated moments later than the turn begins, and the
     * lords' first rounds would miss the first turn.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void begin(Instant now) {
        write(TurnState.first(now));
        clock.standAt(now);
        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {
                    @Override
                    public void afterCompletion(int status) {
                        if (status != STATUS_COMMITTED) {
                            clock.standAt(state.gameNow());
                        }
                    }
                });
    }

    /** Changes the state under its row lock; {@code change} gets it as stored. */
    @Transactional
    public TurnState change(UnaryOperator<TurnState> change) {
        TurnState before = read(" for update");
        TurnState after = change.apply(before);
        if (!after.equals(before)) {
            write(after);
        }
        return after;
    }

    private void write(TurnState next) {
        jdbc.sql(
                        """
                        update turn_state set game_now = :now, turn_number = :number,
                            turn_running = :running, turn_deadline = :deadline,
                            time_left_ms = :left, timer_stopped = :stopped, ended_at = :ended
                        """)
                .param("now", timestamp(next.gameNow()))
                .param("number", next.number())
                .param("running", next.running())
                .param("deadline", timestamp(next.deadline()))
                .param("left", next.timeLeft() == null ? null : next.timeLeft().toMillis())
                .param("stopped", next.stopped())
                .param("ended", timestamp(next.endedAt()))
                .update();
        long change = changes.incrementAndGet();
        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        apply(next, change);
                    }
                });
    }

    /**
     * The row is free again before this runs, so two changes can arrive here the wrong way round:
     * the older one is dropped. While a turn runs the clock is the engine's: a world that ends in
     * it must not fall back to the moment the turn started from.
     */
    private synchronized void apply(TurnState next, long change) {
        if (change < applied) {
            return;
        }
        applied = change;
        state = next;
        if (!next.running()) {
            clock.standAt(next.gameNow());
        }
    }

    private TurnState read(String lock) {
        return jdbc.sql("select * from turn_state" + lock).query(TurnStore::map).single();
    }

    private static TurnState map(ResultSet rs, int row) throws SQLException {
        Long left = rs.getObject("time_left_ms", Long.class);
        return new TurnState(
                instant(rs.getTimestamp("game_now")),
                rs.getInt("turn_number"),
                rs.getBoolean("turn_running"),
                instant(rs.getTimestamp("turn_deadline")),
                left == null ? null : Duration.ofMillis(left),
                rs.getBoolean("timer_stopped"),
                instant(rs.getTimestamp("ended_at")));
    }

    private static Timestamp timestamp(Instant at) {
        return at == null ? null : Timestamp.from(at);
    }

    private static Instant instant(Timestamp at) {
        return at == null ? null : at.toInstant();
    }
}
