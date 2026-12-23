package de.bannerfall.common;

import java.util.Random;

/**
 * Dice that roll the same numbers for the same world seed and purpose, on every machine and every
 * Java version: a seed code (02-game-rules §34) recreates a world with them. Each purpose
 * ("lord:3") has its own dice, so one more roll for one thing never moves the others.
 *
 * <p>The one place that uses {@link Random} in game logic: its algorithm is part of its
 * specification, while the generator behind {@link DefaultRandomSource} may change with the JDK.
 * For the same reason only {@code nextInt(bound)} and {@code nextDouble()} are used, which {@code
 * Random} itself specifies.
 */
public final class WorldDice implements RandomSource {

    private final Random random;

    private WorldDice(long seed) {
        this.random = new Random(seed);
    }

    public static WorldDice of(long worldSeed, String purpose) {
        long mixed = mix(worldSeed);
        for (int i = 0; i < purpose.length(); i++) {
            mixed = mix(mixed ^ purpose.charAt(i));
        }
        return new WorldDice(mixed);
    }

    /** SplitMix64's step: seeds and purposes that look alike start far apart. */
    private static long mix(long value) {
        long z = value + 0x9E3779B97F4A7C15L;
        z = (z ^ (z >>> 30)) * 0xBF58476D1CE4E5B9L;
        z = (z ^ (z >>> 27)) * 0x94D049BB133111EBL;
        return z ^ (z >>> 31);
    }

    @Override
    public double nextDouble() {
        return random.nextDouble();
    }

    @Override
    public int nextInt(int minIncl, int maxIncl) {
        return minIncl + random.nextInt(maxIncl - minIncl + 1);
    }
}
