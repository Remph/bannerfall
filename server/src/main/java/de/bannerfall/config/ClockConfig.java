package de.bannerfall.config;

import de.bannerfall.common.RealTime;
import java.time.Clock;
import java.time.Duration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Fallback;

/**
 * The only source of "now". Never call Instant.now() directly; inject a Clock instead: the {@code
 * GameClock}, or this one with {@link RealTime}.
 */
@Configuration
class ClockConfig {

    /**
     * Ticks in whole milliseconds. The system clock can be finer than PostgreSQL's microseconds;
     * then a time saved and loaded again would differ from the one in memory. With millisecond
     * steps every instant survives the round trip unchanged (and matches the X-Server-Time header).
     */
    @Bean
    @RealTime
    @Fallback // the tests' clock wins
    Clock realClock() {
        return Clock.tick(Clock.systemUTC(), Duration.ofMillis(1));
    }
}
