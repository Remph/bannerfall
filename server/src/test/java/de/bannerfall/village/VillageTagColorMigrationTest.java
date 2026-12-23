package de.bannerfall.village;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * V75's back-fill of {@code village_tag.color} on a database that already has tags: migrated to V74
 * first, then V75 runs. The Spring context of the other tests starts on an empty database, where
 * the back-fill never sees a row.
 */
class VillageTagColorMigrationTest {

    private static PostgreSQLContainer postgres;
    private static DriverManagerDataSource dataSource;

    private int nextX = 1;

    @BeforeAll
    static void startDatabase() {
        postgres = new PostgreSQLContainer(DockerImageName.parse("postgres:18"));
        postgres.start();
        dataSource =
                new DriverManagerDataSource(
                        postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
    }

    @AfterAll
    static void stopDatabase() {
        postgres.stop();
    }

    @Test
    void everyWordGetsOneColourPerPlayerInAlphabeticalOrder() {
        migrate("74");
        JdbcClient jdbc = JdbcClient.create(dataSource);
        long ann = player(jdbc, "ann");
        long ben = player(jdbc, "ben");
        for (String tag : new String[] {"OFF", "DEF", "OFF", "A", "B", "C", "SPY", "X"}) {
            tagged(jdbc, ann, tag);
        }
        tagged(jdbc, ben, "OFF");

        migrate("75");

        assertThat(colours(jdbc, ann))
                .containsExactly(
                        "A ORANGE",
                        "B PURPLE",
                        "C BLUE",
                        "DEF PINK",
                        "OFF CYAN", // both villages with the word
                        "OFF CYAN",
                        "SPY GREY",
                        "X ORANGE"); // the seventh word starts over
        assertThat(colours(jdbc, ben)).containsExactly("OFF ORANGE");
    }

    private static void migrate(String target) {
        Flyway.configure().dataSource(dataSource).target(target).load().migrate();
    }

    private static long player(JdbcClient jdbc, String name) {
        return jdbc.sql(
                        """
                        insert into player (name, npc, protected_until, created_at)
                        values (:name, false, now(), now()) returning id
                        """)
                .param("name", name)
                .query(Long.class)
                .single();
    }

    private void tagged(JdbcClient jdbc, long playerId, String tag) {
        long village =
                jdbc.sql(
                                """
                                insert into village (player_id, x, y, wood, clay, iron,
                                                     resources_updated_at, loyalty_updated_at, created_at)
                                values (:player, :x, 1, 0, 0, 0, now(), now(), now()) returning id
                                """)
                        .param("player", playerId)
                        .param("x", nextX++)
                        .query(Long.class)
                        .single();
        jdbc.sql("insert into village_tag (village_id, player_id, tag) values (?, ?, ?)")
                .params(village, playerId, tag)
                .update();
    }

    private static List<String> colours(JdbcClient jdbc, long playerId) {
        return jdbc.sql(
                        "select tag || ' ' || color from village_tag where player_id = ?"
                                + " order by tag, village_id")
                .param(playerId)
                .query(String.class)
                .list();
    }
}
