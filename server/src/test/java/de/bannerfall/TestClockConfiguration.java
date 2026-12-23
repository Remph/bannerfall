package de.bannerfall;

import de.bannerfall.common.RealTime;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;

/**
 * Integration tests run on a {@link MutableClock}: it stands still unless a test moves it ({@code
 * clock.advance(...)}). It is the {@link RealTime} clock, so the game's clock follows it (the
 * system clock of ClockConfig is only a fallback).
 */
@TestConfiguration(proxyBeanMethods = false)
public class TestClockConfiguration {

    @Bean
    @RealTime
    MutableClock mutableClock() {
        return MutableClock.startingAt("2026-01-01T00:00:00Z");
    }
}
