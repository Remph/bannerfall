package de.bannerfall.blitz;

import de.bannerfall.common.RealTime;
import de.bannerfall.notify.GameNotification;
import de.bannerfall.notify.PlayerNotification;
import de.bannerfall.victory.FrozenTime;
import de.bannerfall.world.WorldService;
import de.bannerfall.world.WorldService.ClockState;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * The nights of a Blitz (02-game-rules §33.2): at the first hour of the night the world stands
 * still, at its last one {@link FrozenTime} moves every game clock on by the night, so everything
 * keeps the time it had left. The same standing still as a solo world's sleep ({@code WorldSleep}),
 * but by the clock and not by who is there.
 *
 * <p>Only the event worker calls {@link #step()}, before each of its rounds, and both changes are
 * dated at the hour itself: a late tick, or a server that was off, lets nothing of the night
 * through. Requests only ask {@link WorldService#resting}, so the two never wait for each other's
 * locks.
 */
@Component
public class WorldNights {

    private static final Logger log = LoggerFactory.getLogger(WorldNights.class);

    private final WorldService worldService;
    private final FrozenTime frozenTime;
    private final Clock clock;
    private final JdbcClient jdbc;
    private final ApplicationEventPublisher events;
    private final TransactionTemplate transaction;

    WorldNights(
            WorldService worldService,
            FrozenTime frozenTime,
            @RealTime Clock clock,
            JdbcClient jdbc,
            ApplicationEventPublisher events,
            PlatformTransactionManager transactionManager) {
        this.worldService = worldService;
        this.frozenTime = frozenTime;
        this.clock = clock;
        this.jdbc = jdbc;
        this.events = events;
        this.transaction = new TransactionTemplate(transactionManager);
    }

    /**
     * Falls asleep or wakes if it is time; at most one of the two, so the caller can run the events
     * that belong between them and ask again.
     *
     * @return whether something changed
     */
    public boolean step() {
        Instant now = clock.instant();
        Instant next = worldService.nextRestChange();
        if (next == null || next.isAfter(now)) {
            return false;
        }
        return Boolean.TRUE.equals(transaction.execute(status -> change(now)));
    }

    private boolean change(Instant now) {
        ClockState state = worldService.lockedClockState();
        Instant at = state.nextRestChange();
        if (at == null || at.isAfter(now)) {
            return false;
        }
        if (state.asleepSince() == null) {
            worldService.setResting(true, at);
            log.info("The world rests for the night, since {}", at);
        } else {
            if (unfinishedAt(state.asleepSince())) {
                // due before the night: they run first, or the night would push them on too
                return false;
            }
            Duration night = Duration.between(state.asleepSince(), at);
            if (night.isPositive()) {
                frozenTime.shift(night, at);
            }
            worldService.setResting(false, at);
            log.info("The world wakes after a night of {} min", night.toMinutes());
        }
        var moved = new GameNotification.WorldTimeMoved();
        for (long playerId :
                jdbc.sql("select id from player where npc = false order by id")
                        .query(Long.class)
                        .list()) {
            events.publishEvent(new PlayerNotification(playerId, moved));
        }
        return true;
    }

    private boolean unfinishedAt(Instant asleepSince) {
        return jdbc.sql(
                        "select exists (select 1 from game_event where status = 'PENDING' and"
                                + " due_at <= ?)")
                .param(Timestamp.from(asleepSince))
                .query(Boolean.class)
                .single();
    }
}
