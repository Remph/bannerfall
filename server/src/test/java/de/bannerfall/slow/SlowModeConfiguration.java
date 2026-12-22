package de.bannerfall.slow;

import java.lang.reflect.InvocationHandler;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.sql.CallableStatement;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import java.util.concurrent.atomic.AtomicLong;
import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.ApplicationListener;
import org.springframework.context.annotation.Bean;
import org.springframework.context.event.ContextRefreshedEvent;

/**
 * Slow mode (Gradle task {@code slowTest}, off in every normal run): the database answers late, as
 * it does on a slow CI runner, so races between a write and what reads it become likely on any
 * machine. Only the news is late, the code under test is untouched: a statement or a commit has
 * really happened when the caller is held back by a random time between 0 and {@code
 * bannerfall.slow.statement-ms} / {@code bannerfall.slow.commit-ms}.
 *
 * <p>A JDBC connection is one ordered conversation, so one caller's answers cannot overtake each
 * other here (the ordering rule of the queue in the web's slow mode does not come up). Different
 * connections do overtake each other, as they do for real. The delays start once the application
 * context is up: Flyway and the startup of the world run at full speed.
 *
 * <p>The random numbers come from one seed ({@code bannerfall.slow.seed}, printed at the start): a
 * failing run is repeated with the same seed. The threads still take their draws in the order the
 * machine runs them, so the seed replays the delays, not the exact interleaving.
 */
@TestConfiguration(proxyBeanMethods = false)
@ConditionalOnProperty(name = "bannerfall.slow.enabled", havingValue = "true")
public class SlowModeConfiguration {

    private static final Logger LOG = LoggerFactory.getLogger(SlowModeConfiguration.class);

    @Bean
    static SlowDelays slowDelays() {
        long seed = Long.getLong("bannerfall.slow.seed", System.nanoTime() & 0xFFFFFFFFL);
        long statementMs = Long.getLong("bannerfall.slow.statement-ms", 3);
        long commitMs = Long.getLong("bannerfall.slow.commit-ms", 25);
        LOG.warn(
                "SLOW MODE on: statements wait 0-{} ms, commits 0-{} ms, seed {} (replay with"
                        + " SLOW_SEED={})",
                statementMs,
                commitMs,
                seed,
                seed);
        return new SlowDelays(seed, statementMs, commitMs);
    }

    @Bean
    static BeanPostProcessor slowDataSources(SlowDelays delays) {
        return new BeanPostProcessor() {
            @Override
            public Object postProcessAfterInitialization(Object bean, String beanName) {
                if (bean instanceof DataSource dataSource && !(bean instanceof SlowMarker)) {
                    return wrap(dataSource, delays);
                }
                return bean;
            }
        };
    }

    @Bean
    static ApplicationListener<ContextRefreshedEvent> slowStart(SlowDelays delays) {
        return event -> delays.start();
    }

    /** Marks a wrapped data source, so none is wrapped twice. */
    interface SlowMarker {}

    private static DataSource wrap(DataSource target, SlowDelays delays) {
        List<Class<?>> types = new ArrayList<>(List.of(DataSource.class, SlowMarker.class));
        if (target instanceof AutoCloseable) {
            types.add(AutoCloseable.class);
        }
        return (DataSource)
                Proxy.newProxyInstance(
                        SlowModeConfiguration.class.getClassLoader(),
                        types.toArray(Class<?>[]::new),
                        (proxy, method, args) -> {
                            Object result = call(target, method, args);
                            if (result instanceof Connection connection
                                    && "getConnection".equals(method.getName())) {
                                return wrap(connection, Connection.class, delays);
                            }
                            return result;
                        });
    }

    private static <T> T wrap(T target, Class<T> type, SlowDelays delays) {
        InvocationHandler handler =
                (proxy, method, args) -> {
                    Object result = call(target, method, args);
                    String name = method.getName();
                    if (target instanceof Connection) {
                        if (name.equals("commit")) {
                            delays.commit();
                        } else if (result instanceof CallableStatement s) {
                            return wrap(s, CallableStatement.class, delays);
                        } else if (result instanceof PreparedStatement s) {
                            return wrap(s, PreparedStatement.class, delays);
                        } else if (result instanceof Statement s) {
                            return wrap(s, Statement.class, delays);
                        }
                    } else if (name.startsWith("execute")) {
                        delays.statement();
                    }
                    return result;
                };
        return type.cast(
                Proxy.newProxyInstance(
                        SlowModeConfiguration.class.getClassLoader(),
                        new Class<?>[] {type},
                        handler));
    }

    private static Object call(Object target, java.lang.reflect.Method method, Object[] args)
            throws Throwable {
        try {
            return method.invoke(target, args);
        } catch (InvocationTargetException e) {
            throw e.getCause();
        }
    }

    /** The delays, and how long they waited (for the test that proves slow mode is on). */
    public static final class SlowDelays {
        private final Random random;
        private final long statementMs;
        private final long commitMs;
        private volatile boolean started;
        private final AtomicLong longestStatementNanos = new AtomicLong();
        private final AtomicLong longestCommitNanos = new AtomicLong();
        private final AtomicLong statements = new AtomicLong();
        private final AtomicLong commits = new AtomicLong();

        SlowDelays(long seed, long statementMs, long commitMs) {
            this.random = new Random(seed);
            this.statementMs = statementMs;
            this.commitMs = commitMs;
        }

        void start() {
            started = true;
        }

        public long statementMs() {
            return statementMs;
        }

        public long commitMs() {
            return commitMs;
        }

        /** The longest a statement was held back, in nanoseconds, since the context came up. */
        public long longestStatementNanos() {
            return longestStatementNanos.get();
        }

        public long longestCommitNanos() {
            return longestCommitNanos.get();
        }

        /** How many statements were held back since the context came up. */
        public long statements() {
            return statements.get();
        }

        /** How many commits were held back since the context came up. */
        public long commits() {
            return commits.get();
        }

        void statement() {
            wait(statementMs, longestStatementNanos, statements);
        }

        void commit() {
            wait(commitMs, longestCommitNanos, commits);
        }

        private void wait(long maxMs, AtomicLong longest, AtomicLong count) {
            if (!started || maxMs <= 0) {
                return;
            }
            count.incrementAndGet();
            long nanos = (long) (random.nextDouble() * maxMs * 1_000_000L);
            longest.accumulateAndGet(nanos, Math::max);
            try {
                Thread.sleep(nanos / 1_000_000L, (int) (nanos % 1_000_000L));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
    }
}
