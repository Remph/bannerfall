package de.bannerfall.rules;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Optional;

/**
 * The hours a Blitz rests at night (02-game-rules §33.2): from {@code startHour} to {@code endHour}
 * in {@code zone}, across midnight if the end is the smaller one. Equal hours are no nights at all.
 * Pure value, built from the world settings.
 */
public record RestHours(int startHour, int endHour, ZoneId zone) {

    /** One night: the world stands still from {@code start} until {@code end}. */
    public record Night(Instant start, Instant end) {}

    public RestHours {
        if (startHour < 0 || startHour > 23 || endHour < 0 || endHour > 23) {
            throw new IllegalArgumentException(
                    "hours must be in 0–23: " + startHour + ", " + endHour);
        }
    }

    /** A world without nights. */
    public static RestHours none(ZoneId zone) {
        return new RestHours(0, 0, zone);
    }

    public boolean isNone() {
        return startHour == endHour;
    }

    /** The first night that ends after {@code at}: the one around it, else the next. */
    public Optional<Night> firstEndingAfter(Instant at) {
        if (isNone()) {
            return Optional.empty();
        }
        LocalDate day = at.atZone(zone).toLocalDate().minusDays(1);
        while (true) {
            Instant start = day.atTime(startHour, 0).atZone(zone).toInstant();
            LocalDate endDay = startHour < endHour ? day : day.plusDays(1);
            Instant end = endDay.atTime(endHour, 0).atZone(zone).toInstant();
            // the hour that is skipped in spring can leave a night of no length
            if (end.isAfter(at) && end.isAfter(start)) {
                return Optional.of(new Night(start, end));
            }
            day = day.plusDays(1);
        }
    }

    /** The night {@code at} lies in (its start belongs to it, its end doesn't). */
    public Optional<Night> around(Instant at) {
        return firstEndingAfter(at).filter(night -> !night.start().isAfter(at));
    }

    /** Whether {@code at} lies inside a night: after its start and before its end. */
    public boolean inside(Instant at) {
        return around(at).filter(night -> night.start().isBefore(at)).isPresent();
    }

    /** When the world falls asleep next, never before {@code from}; empty without nights. */
    public Optional<Instant> sleepsAt(Instant from) {
        return firstEndingAfter(from).map(night -> later(night.start(), from));
    }

    /**
     * When a world asleep since {@code since} wakes, never before {@code from}: at the end of the
     * night it fell asleep in, or at {@code from} if that is no night any more (the host changed
     * the hours).
     */
    public Instant wakesAt(Instant since, Instant from) {
        return around(since).map(night -> later(night.end(), from)).orElse(later(since, from));
    }

    /** The time from {@code from} to {@code to} that is played, without the nights in it. */
    public Duration played(Instant from, Instant to) {
        Duration played = Duration.between(from, to);
        Instant at = from;
        while (at.isBefore(to)) {
            Night night = firstEndingAfter(at).orElse(null);
            if (night == null || !night.start().isBefore(to)) {
                break;
            }
            Instant end = night.end().isBefore(to) ? night.end() : to;
            played = played.minus(Duration.between(later(night.start(), at), end));
            at = night.end();
        }
        return played;
    }

    private static Instant later(Instant a, Instant b) {
        return a.isAfter(b) ? a : b;
    }
}
