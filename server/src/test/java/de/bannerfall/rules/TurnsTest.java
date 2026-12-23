package de.bannerfall.rules;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import org.junit.jupiter.api.Test;

/** The times of a world in turns (02-game-rules §35). */
class TurnsTest {

    private static final ZoneId BERLIN = ZoneId.of("Europe/Berlin");
    private static final Instant STANDING = Instant.parse("2027-03-01T10:00:00Z");
    private static final Duration DAY = Duration.ofHours(24);

    @Test
    void anOrderOfThePlanningIsPartOfTheTurnThatFollows() {
        assertThat(Turns.end(STANDING, STANDING)).isEqualTo(STANDING.plus(DAY));
    }

    @Test
    void whatIsSentWhileTheTurnRunsBelongsToItAndAtItsVeryEndToTheNext() {
        assertThat(Turns.end(STANDING, STANDING.plus(DAY).minusMillis(1)))
                .isEqualTo(STANDING.plus(DAY));
        assertThat(Turns.end(STANDING, STANDING.plus(DAY)))
                .isEqualTo(STANDING.plus(DAY.multipliedBy(2)));
    }

    @Test
    void anAttackIsSeenForATurnOnlyIfItLandsAfterTheOneItWasSentIn() {
        assertThat(Turns.landsUnseen(STANDING, STANDING, STANDING.plusSeconds(60))).isTrue();
        assertThat(Turns.landsUnseen(STANDING, STANDING, STANDING.plus(DAY))).isTrue();
        assertThat(Turns.landsUnseen(STANDING, STANDING, STANDING.plus(DAY).plusMillis(1)))
                .isFalse();
        // sent by a lord or an automation in the middle of the turn
        Instant inside = STANDING.plus(Duration.ofHours(23));
        assertThat(Turns.landsUnseen(STANDING, inside, inside.plus(Duration.ofHours(2)))).isFalse();
    }

    @Test
    void theNextHourIsTheNearestOneStillToCome() {
        List<Integer> hours = List.of(20, 12);
        assertThat(Turns.nextHour(hours, BERLIN, Instant.parse("2027-01-10T09:00:00Z")))
                .isEqualTo("2027-01-10T11:00:00Z");
        // exactly at noon: noon is over
        assertThat(Turns.nextHour(hours, BERLIN, Instant.parse("2027-01-10T11:00:00Z")))
                .isEqualTo("2027-01-10T19:00:00Z");
        assertThat(Turns.nextHour(hours, BERLIN, Instant.parse("2027-01-10T21:00:00Z")))
                .isEqualTo("2027-01-11T11:00:00Z");
    }

    @Test
    void theHoursAreTheOnesOnTheClockOnTheWallInSummerToo() {
        List<Integer> noon = List.of(12);
        assertThat(Turns.nextHour(noon, BERLIN, Instant.parse("2027-07-10T09:00:00Z")))
                .isEqualTo("2027-07-10T10:00:00Z");
        // the night the clocks go forward: two o'clock is three
        assertThat(Turns.nextHour(List.of(2), BERLIN, Instant.parse("2027-03-27T23:00:00Z")))
                .isEqualTo("2027-03-28T01:00:00Z");
        // two hours that fall together that night are one turn, not two
        Instant both = Turns.nextHour(List.of(2, 3), BERLIN, Instant.parse("2027-03-27T23:00:00Z"));
        assertThat(Turns.nextHour(List.of(2, 3), BERLIN, both)).isEqualTo("2027-03-29T00:00:00Z");
    }
}
