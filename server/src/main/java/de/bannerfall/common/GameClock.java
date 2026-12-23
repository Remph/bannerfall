package de.bannerfall.common;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

/**
 * The time of the game, what every {@code Clock} without {@link RealTime} is. It is the real time,
 * except in a world in turns (02-game-rules §35): there it stands still while everybody plans and
 * walks from event to event while the turn runs. Only {@code TurnStore} and {@code TurnEngine} move
 * it.
 *
 * <p>Both clocks are the same until such a world opens, and afterwards the game's time can be far
 * ahead of or behind the real one: never compare a time of one with a time of the other.
 */
@Component
@Primary
public class GameClock extends Clock {

    private final Clock real;

    /** Null: the game follows the real time. */
    private volatile Instant standing;

    public GameClock(@RealTime Clock real) {
        this.real = real;
    }

    @Override
    public Instant instant() {
        Instant now = standing;
        return now != null ? now : real.instant();
    }

    /** Stops the game's time at {@code at}; null lets it follow the real time again. */
    public void standAt(Instant at) {
        standing = at;
    }

    @Override
    public ZoneId getZone() {
        return real.getZone();
    }

    @Override
    public Clock withZone(ZoneId zone) {
        return this; // the game only uses UTC
    }
}
