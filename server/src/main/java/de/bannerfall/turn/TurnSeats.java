package de.bannerfall.turn;

import de.bannerfall.common.RealTime;
import de.bannerfall.notify.GameNotification;
import de.bannerfall.notify.PlayerNotification;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Who is ready, away or still planning (02-game-rules §35.2). */
@Component
class TurnSeats {

    private final JdbcClient jdbc;
    private final ApplicationEventPublisher events;
    private final Clock realTime;

    TurnSeats(JdbcClient jdbc, ApplicationEventPublisher events, @RealTime Clock realTime) {
        this.jdbc = jdbc;
        this.events = events;
        this.realTime = realTime;
    }

    /** Everybody who counts, by name: humans with a village whose account can log in. */
    List<TurnSeat> all() {
        return jdbc.sql(
                        """
                        select p.id, p.name, p.turn_ready, p.turn_away
                        from player p join account a on a.id = p.account_id
                        where not p.npc and p.village_count > 0 and not a.disabled
                          and (a.banned_until is null or a.banned_until <= :now)
                        order by lower(p.name), p.id
                        """)
                .param("now", Timestamp.from(realTime.instant()))
                .query((rs, row) ->
                        new TurnSeat(
                                rs.getLong("id"),
                                rs.getString("name"),
                                rs.getBoolean("turn_ready"),
                                rs.getBoolean("turn_away")))
                .list();
    }

    /** Whoever is ready is here. */
    @Transactional(propagation = Propagation.MANDATORY)
    void setReady(long playerId, boolean ready) {
        changed(
                jdbc.sql(
                                """
                                update player set turn_ready = :ready,
                                    turn_away = turn_away and not :ready
                                where id = :player and (turn_ready <> :ready or turn_away)
                                """)
                        .param("ready", ready)
                        .param("player", playerId)
                        .update());
    }

    @Transactional(propagation = Propagation.MANDATORY)
    void setAway(long playerId, boolean away) {
        changed(
                jdbc.sql(
                                """
                                update player set turn_away = :away,
                                    turn_ready = turn_ready and not :away
                                where id = :player and turn_away <> :away
                                """)
                        .param("away", away)
                        .param("player", playerId)
                        .update());
    }

    /** A new turn: everybody plans again. Who is away stays away. */
    @Transactional(propagation = Propagation.MANDATORY)
    void allPlanning() {
        jdbc.sql("update player set turn_ready = false where turn_ready").update();
    }

    private void changed(int rows) {
        if (rows > 0) {
            tell(new GameNotification.TurnChanged());
        }
    }

    /** To every human, also one without a village or a say. */
    @Transactional(propagation = Propagation.MANDATORY)
    void tell(GameNotification notification) {
        for (long id : humanIds()) {
            events.publishEvent(new PlayerNotification(id, notification));
        }
    }

    Set<Long> humanIds() {
        return new HashSet<>(
                jdbc.sql("select id from player where not npc").query(Long.class).list());
    }
}
