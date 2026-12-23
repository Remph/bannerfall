package de.bannerfall.rules;

import static org.assertj.core.api.Assertions.assertThat;

import de.bannerfall.rules.RestHours.Night;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;

/** The nights of a Blitz (02-game-rules §33.2). */
class RestHoursTest {

    private static final ZoneId BERLIN = ZoneId.of("Europe/Berlin");
    private static final RestHours NIGHT = new RestHours(23, 8, BERLIN);

    @Test
    void theNightBelongsToItsFirstHourAndEndsAtItsLast() {
        assertThat(NIGHT.around(at("2026-11-06T22:59:59"))).isEmpty();
        Night night = new Night(at("2026-11-06T23:00:00"), at("2026-11-07T08:00:00"));
        assertThat(NIGHT.around(at("2026-11-06T23:00:00"))).contains(night);
        assertThat(NIGHT.around(at("2026-11-07T07:59:59"))).contains(night);
        assertThat(NIGHT.around(at("2026-11-07T08:00:00"))).isEmpty();
    }

    @Test
    void anEndOnTheHourItselfIsNotInsideTheNight() {
        assertThat(NIGHT.inside(at("2026-11-06T23:00:00"))).isFalse();
        assertThat(NIGHT.inside(at("2026-11-06T23:00:01"))).isTrue();
        assertThat(NIGHT.inside(at("2026-11-07T07:59:59"))).isTrue();
        assertThat(NIGHT.inside(at("2026-11-07T08:00:00"))).isFalse();
    }

    @Test
    void theHoursMayLieInOneDay() {
        RestHours noon = new RestHours(12, 14, BERLIN);
        assertThat(noon.around(at("2026-11-06T13:00:00")))
                .contains(new Night(at("2026-11-06T12:00:00"), at("2026-11-06T14:00:00")));
        assertThat(noon.sleepsAt(at("2026-11-06T14:00:00"))).contains(at("2026-11-07T12:00:00"));
    }

    @Test
    void theWorldSleepsAtTheHourButNeverBeforeItsNightsCount() {
        assertThat(NIGHT.sleepsAt(at("2026-11-06T18:00:00"))).contains(at("2026-11-06T23:00:00"));
        // opened, or given these hours, in the middle of the night
        assertThat(NIGHT.sleepsAt(at("2026-11-07T01:30:00"))).contains(at("2026-11-07T01:30:00"));
        // it just woke: the next night
        assertThat(NIGHT.sleepsAt(at("2026-11-07T08:00:00"))).contains(at("2026-11-07T23:00:00"));
    }

    @Test
    void theWorldWakesAtTheEndOfTheNightOrAtOnceWhenItIsNoneAnyMore() {
        Instant asleep = at("2026-11-06T23:00:00");
        assertThat(NIGHT.wakesAt(asleep, asleep)).isEqualTo(at("2026-11-07T08:00:00"));
        // the host moved the hours at one o'clock: now they end at two, or have ended, or are none
        Instant changed = at("2026-11-07T01:00:00");
        assertThat(new RestHours(23, 2, BERLIN).wakesAt(asleep, changed))
                .isEqualTo(at("2026-11-07T02:00:00"));
        assertThat(new RestHours(22, 0, BERLIN).wakesAt(asleep, changed)).isEqualTo(changed);
        assertThat(RestHours.none(BERLIN).wakesAt(asleep, changed)).isEqualTo(changed);
    }

    @Test
    void equalHoursAreNoNights() {
        RestHours none = new RestHours(5, 5, BERLIN);
        assertThat(none.isNone()).isTrue();
        assertThat(none.sleepsAt(at("2026-11-06T18:00:00"))).isEmpty();
        assertThat(none.inside(at("2026-11-06T05:30:00"))).isFalse();
        assertThat(none.played(at("2026-11-06T18:00:00"), at("2026-11-08T22:00:00")))
                .isEqualTo(Duration.ofHours(52));
    }

    @Test
    void theWeekendHasThirtyFourPlayedHours() {
        assertThat(NIGHT.played(at("2026-11-06T18:00:00"), at("2026-11-08T22:00:00")))
                .isEqualTo(Duration.ofHours(34));
        // from inside a night, and to inside one
        assertThat(NIGHT.played(at("2026-11-07T03:00:00"), at("2026-11-08T02:00:00")))
                .isEqualTo(Duration.ofHours(15));
        assertThat(NIGHT.played(at("2026-11-07T01:00:00"), at("2026-11-07T02:00:00")))
                .isEqualTo(Duration.ZERO);
    }

    @Test
    void theClocksGoingForwardOrBackChangeTheNightNotTheHours() {
        // 2026-03-29: 2:00 becomes 3:00; 2026-10-25: 3:00 becomes 2:00
        assertThat(length(NIGHT.around(at("2026-03-29T00:00:00")).orElseThrow()))
                .isEqualTo(Duration.ofHours(8));
        assertThat(length(NIGHT.around(at("2026-10-25T00:00:00")).orElseThrow()))
                .isEqualTo(Duration.ofHours(10));
        // the one hour of these nights does not exist on that day
        RestHours skipped = new RestHours(2, 3, BERLIN);
        assertThat(skipped.sleepsAt(at("2026-03-28T12:00:00"))).contains(at("2026-03-30T02:00:00"));
    }

    private static Duration length(Night night) {
        return Duration.between(night.start(), night.end());
    }

    private static Instant at(String local) {
        return LocalDateTime.parse(local).atZone(BERLIN).toInstant();
    }
}
