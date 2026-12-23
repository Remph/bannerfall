package de.bannerfall.rules;

import static org.assertj.core.api.Assertions.assertThat;

import de.bannerfall.world.WorldMode;
import de.bannerfall.world.WorldSettings;
import java.time.Duration;
import org.junit.jupiter.api.Test;

/** The times that ignore the world speed, except in a Blitz (02-game-rules §33.3). */
class WorldPaceTest {

    private static final WorldSettings FAST = WorldSettings.builder().speed(48).build();
    private static final WorldSettings BLITZ = FAST.toBuilder().mode(WorldMode.BLITZ).build();

    @Test
    void aRealDayStaysOneInEveryOtherWorld() {
        assertThat(WorldPace.day(FAST)).isEqualTo(Duration.ofHours(24));
        assertThat(WorldPace.of(FAST, Duration.ofHours(2))).isEqualTo(Duration.ofHours(2));
        assertThat(WorldPace.hours(FAST, 24)).isEqualTo(24);
    }

    @Test
    void aBlitzPlaysItsDaysAtTheWorldSpeed() {
        assertThat(WorldPace.day(BLITZ)).isEqualTo(Duration.ofMinutes(30));
        assertThat(WorldPace.of(BLITZ, Duration.ofHours(2))).isEqualTo(Duration.ofSeconds(150));
        assertThat(WorldPace.hours(BLITZ, 24)).isEqualTo(0.5);
    }

    @Test
    void nothingBecomesShorterThanASecond() {
        WorldSettings thousand = BLITZ.toBuilder().speed(1000).build();
        assertThat(WorldPace.of(thousand, Duration.ofMinutes(1))).isEqualTo(Duration.ofSeconds(1));
    }
}
