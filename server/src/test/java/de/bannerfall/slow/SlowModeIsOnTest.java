package de.bannerfall.slow;

import static org.assertj.core.api.Assertions.assertThat;

import de.bannerfall.IntegrationTest;
import de.bannerfall.slow.SlowModeConfiguration.SlowDelays;
import java.sql.Connection;
import java.sql.PreparedStatement;
import javax.sql.DataSource;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Proves that slow mode is really on in a {@code slowTest} run (tag {@code slow-only}: it runs only
 * there): without it a green slow run might be an ordinary one, for example after a refactor that
 * stopped wrapping the data source. Each test checks that every one of its own twelve statements or
 * commits went through the delay, and that the longest wait reached a quarter of the maximum (all
 * twelve under a quarter by chance: 1 in 16 million). The wall-clock time alone proves little,
 * since a real round trip can take that long too.
 */
@IntegrationTest
@Tag("slow-only")
class SlowModeIsOnTest {

    @Autowired private DataSource dataSource;
    @Autowired private SlowDelays delays;

    @Test
    void statementsAreHeldBack() throws Exception {
        assertThat(delays.statementMs()).isPositive();
        long longest = 0;
        long before;
        long after;
        try (Connection connection = dataSource.getConnection();
                PreparedStatement statement = connection.prepareStatement("select 1")) {
            before = delays.statements();
            for (int i = 0; i < 12; i++) {
                long start = System.nanoTime();
                statement.executeQuery().close();
                longest = Math.max(longest, System.nanoTime() - start);
            }
            after = delays.statements();
        }
        assertThat(after - before).isGreaterThanOrEqualTo(12);
        long quarter = delays.statementMs() * 1_000_000L / 4;
        assertThat(longest).isGreaterThanOrEqualTo(quarter);
        assertThat(delays.longestStatementNanos()).isGreaterThanOrEqualTo(quarter);
    }

    @Test
    void commitsAreHeldBack() throws Exception {
        assertThat(delays.commitMs()).isPositive();
        long longest = 0;
        long before;
        long after;
        try (Connection connection = dataSource.getConnection()) {
            connection.setAutoCommit(false);
            before = delays.commits();
            for (int i = 0; i < 12; i++) {
                long start = System.nanoTime();
                connection.commit();
                longest = Math.max(longest, System.nanoTime() - start);
            }
            after = delays.commits();
        }
        assertThat(after - before).isGreaterThanOrEqualTo(12);
        long quarter = delays.commitMs() * 1_000_000L / 4;
        assertThat(longest).isGreaterThanOrEqualTo(quarter);
        assertThat(delays.longestCommitNanos()).isGreaterThanOrEqualTo(quarter);
    }
}
