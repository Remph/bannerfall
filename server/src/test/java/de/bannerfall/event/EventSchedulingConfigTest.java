package de.bannerfall.event;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.task.TaskSchedulingAutoConfiguration;
import org.springframework.boot.test.context.runner.WebApplicationContextRunner;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

/**
 * {@code @Scheduled} (event worker, cleanup) runs on Boot's scheduler, not on the STOMP broker's
 * pool, although the broker brings its own {@code TaskScheduler} bean. The integration tests switch
 * the scheduler off, so this small context checks it with the scheduler on.
 */
class EventSchedulingConfigTest {

    @Test
    void scheduledRunsOnBootsSchedulerNotOnTheBrokersPool() {
        new WebApplicationContextRunner()
                .withConfiguration(AutoConfigurations.of(TaskSchedulingAutoConfiguration.class))
                .withUserConfiguration(Broker.class, EventSchedulingConfig.class, Probe.class)
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    String thread = context.getBean(Probe.class).thread.get(5, TimeUnit.SECONDS);
                    assertThat(thread).startsWith("scheduling-");
                });
    }

    @Test
    void theHeartbeatRunsWhileTheEventWorkerIsBusy() {
        new WebApplicationContextRunner()
                .withConfiguration(AutoConfigurations.of(TaskSchedulingAutoConfiguration.class))
                .withUserConfiguration(Broker.class, EventSchedulingConfig.class, Busy.class)
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    Busy busy = context.getBean(Busy.class);
                    String thread = busy.beat.get(5, TimeUnit.SECONDS);
                    busy.release.countDown();
                    assertThat(thread).startsWith("heartbeat-");
                });
    }

    /** A broker like {@code WebSocketConfig}'s, which brings the "MessageBroker-N" scheduler. */
    @Configuration
    @EnableWebSocketMessageBroker
    static class Broker implements WebSocketMessageBrokerConfigurer {

        @Override
        public void registerStompEndpoints(StompEndpointRegistry registry) {
            registry.addEndpoint("/ws");
        }

        @Override
        public void configureMessageBroker(MessageBrokerRegistry registry) {
            registry.enableSimpleBroker("/topic", "/queue");
        }
    }

    static class Probe {

        final CompletableFuture<String> thread = new CompletableFuture<>();

        @Scheduled(fixedDelay = 10)
        void tick() {
            thread.complete(Thread.currentThread().getName());
        }
    }

    /** An event round that ends only after a heartbeat that began during it. */
    static class Busy {

        final CompletableFuture<String> beat = new CompletableFuture<>();
        final CountDownLatch release = new CountDownLatch(1);
        final CountDownLatch working = new CountDownLatch(1);

        @Scheduled(fixedDelay = 10)
        void work() throws InterruptedException {
            working.countDown();
            release.await(10, TimeUnit.SECONDS);
        }

        @Scheduled(fixedDelay = 10, scheduler = "heartbeatScheduler")
        void beat() throws InterruptedException {
            if (working.await(5, TimeUnit.SECONDS)) {
                beat.complete(Thread.currentThread().getName());
            }
        }
    }
}
