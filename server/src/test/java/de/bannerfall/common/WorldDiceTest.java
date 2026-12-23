package de.bannerfall.common;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

/** The dice of a seed code: the same everywhere and for ever. */
class WorldDiceTest {

    @Test
    void theRollsOfASeedNeverChange() {
        RandomSource dice = WorldDice.of(123_456_789_012L, "lord:3");

        // Another value here makes every saved seed code give another map (SeedCode.VERSION)
        assertThat(rolls(dice)).containsExactly(99, 24, 28, 5, 32, 1, 57, 50);
        assertThat(dice.nextDouble()).isEqualTo(0.9337182638617517);
    }

    @Test
    void theSamePurposeRollsTheSameAndAnotherOneDoesNot() {
        assertThat(rolls(WorldDice.of(7, "lord:1"))).isEqualTo(rolls(WorldDice.of(7, "lord:1")));
        assertThat(rolls(WorldDice.of(7, "lord:1"))).isNotEqualTo(rolls(WorldDice.of(7, "lord:2")));
        assertThat(rolls(WorldDice.of(7, "lord:1"))).isNotEqualTo(rolls(WorldDice.of(8, "lord:1")));
    }

    @Test
    void bothEndsOfTheRangeAreRolled() {
        RandomSource dice = WorldDice.of(1, "range");

        assertThat(IntStream.range(0, 200).map(i -> dice.nextInt(2, 4)).distinct().sorted())
                .containsExactly(2, 3, 4);
        assertThat(dice.nextInt(5, 5)).isEqualTo(5);
    }

    private static int[] rolls(RandomSource dice) {
        return IntStream.range(0, 8).map(i -> dice.nextInt(1, 100)).toArray();
    }
}
