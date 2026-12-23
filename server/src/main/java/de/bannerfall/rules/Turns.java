package de.bannerfall.rules;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

/** The times of a world in turns (02-game-rules §35). */
public final class Turns {

    /** How far the game's time moves in one turn, whatever the world's speed. */
    public static final Duration LENGTH = Duration.ofHours(24);

    private Turns() {}

    /**
     * When the turn is over that something sent at {@code now} takes part in, this one or a later
     * one. What is sent in the very moment a turn ends belongs to the next one.
     *
     * @param standing where the game's time stood when the turn was planned
     */
    public static Instant end(Instant standing, Instant now) {
        long before = Math.max(0, Duration.between(standing, now).dividedBy(LENGTH));
        return standing.plus(LENGTH.multipliedBy(before + 1));
    }

    /**
     * Whether an attack sent at {@code now} would land before its target could see it (§35.5): in
     * the turn it was sent.
     */
    public static boolean landsUnseen(Instant standing, Instant now, Instant arriveAt) {
        return !arriveAt.isAfter(end(standing, now));
    }

    /**
     * The next of the fixed hours after {@code after}, exclusive.
     *
     * @param hours 0 to 23, at least one
     */
    public static Instant nextHour(List<Integer> hours, ZoneId zone, Instant after) {
        LocalDate day = after.atZone(zone).toLocalDate();
        while (true) {
            LocalDate date = day;
            // sorted by the moment, not the hour: a clock change can swap two of them
            var next =
                    hours.stream()
                            .map(hour -> date.atTime(hour, 0).atZone(zone).toInstant())
                            .filter(at -> at.isAfter(after))
                            .min(Instant::compareTo);
            if (next.isPresent()) {
                return next.get();
            }
            day = day.plusDays(1);
        }
    }
}
