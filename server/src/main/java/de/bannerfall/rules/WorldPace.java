package de.bannerfall.rules;

import de.bannerfall.world.WorldSettings;
import java.time.Duration;

/**
 * The times that ignore the world speed because they protect a real day or night (the lords' attack
 * caps, their farm budget, barbarian walls, a guild banner's lock …). A Blitz is over in a weekend
 * and stands still at night, so there they follow the speed (02-game-rules §33.3). The one place
 * that decides it.
 */
public final class WorldPace {

    private static final Duration DAY = Duration.ofHours(24);

    private WorldPace() {}

    /** A real day; in a Blitz a game day ({@code 24 h ÷ speed}). */
    public static Duration day(WorldSettings world) {
        return of(world, DAY);
    }

    /** {@code real} as it is; in a Blitz divided by the speed. */
    public static Duration of(WorldSettings world, Duration real) {
        return world.blitz()
                ? Duration.ofMillis(Math.max(1000, Math.round(real.toMillis() / world.speed())))
                : real;
    }

    /** {@link #of(WorldSettings, Duration)} for a number of hours. */
    public static double hours(WorldSettings world, double real) {
        return world.blitz() ? real / world.speed() : real;
    }
}
