package de.bannerfall.turn;

import static de.bannerfall.TestPlayer.body;
import static de.bannerfall.TestPlayer.number;
import static org.assertj.core.api.Assertions.assertThat;

import de.bannerfall.MutableClock;
import de.bannerfall.TestFields;
import de.bannerfall.TestPlayer;
import de.bannerfall.common.Coordinates;
import de.bannerfall.world.WorldService;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.extension.AfterEachCallback;
import org.junit.jupiter.api.extension.BeforeEachCallback;
import org.junit.jupiter.api.extension.ExtensionContext;
import org.springframework.context.ApplicationContext;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.junit.jupiter.SpringExtension;

/**
 * Turns the shared test world into one in turns for each test of a class ({@code @ExtendWith}), and
 * back. The players other classes left behind are away, so nobody waits for them. The turn is only
 * ever run by the test, through {@code TurnEngine.step()}.
 */
public class TurnWorld implements BeforeEachCallback, AfterEachCallback {

    @Override
    public void beforeEach(ExtensionContext context) {
        open(SpringExtension.getApplicationContext(context));
    }

    @Override
    public void afterEach(ExtensionContext context) {
        close(SpringExtension.getApplicationContext(context));
    }

    /** For a test in the middle of a class for ordinary worlds; {@link #close} it afterwards. */
    public static void open(ApplicationContext spring) {
        JdbcClient jdbc = spring.getBean(JdbcClient.class);
        MutableClock clock = spring.getBean(MutableClock.class);
        clear(jdbc);
        // whole seconds, as the database would round it
        clock.set(Instant.ofEpochSecond(clock.instant().getEpochSecond() + 1));
        Timestamp now = Timestamp.from(clock.instant());
        jdbc.sql("update player set turn_away = true").update();
        jdbc.sql(
                        """
                        update world_settings set mode = 'TURNS', turn_pace = 'TABLE',
                            turn_minutes = 4, turn_hours = '{12,20}', turn_limit = 40,
                            guilds_enabled = true, initialized_at = ?
                        """)
                .param(now)
                .update();
        jdbc.sql("update turn_state set game_now = ?, turn_number = 1").param(now).update();
        reload(spring);
    }

    public static void close(ApplicationContext spring) {
        JdbcClient jdbc = spring.getBean(JdbcClient.class);
        // what the turns wrote must not lie in the future of the tests that follow
        Instant game = spring.getBean(TurnStore.class).current().gameNow();
        MutableClock clock = spring.getBean(MutableClock.class);
        if (game != null && game.isAfter(clock.instant())) {
            clock.set(game);
        }
        clear(jdbc);
        jdbc.sql(
                        """
                        update world_settings set mode = 'STANDARD', turn_pace = 'TABLE',
                            turn_minutes = 4, turn_hours = '{12,20}', turn_limit = 40,
                            initialized_at = null, ends_at = null, ended_at = null,
                            victory_leader = null, victory_leader_since = null
                        """)
                .update();
        reload(spring);
    }

    private static void clear(JdbcClient jdbc) {
        for (String table :
                new String[] {
                    "game_event",
                    "movement",
                    "trade_offer",
                    "trade_transport",
                    "turn_note",
                    "turn_summary",
                    "world_result_side",
                    "world_result",
                    "chronicle_frame",
                    "chronicle_event",
                    "player_day",
                    "world_day"
                }) {
            jdbc.sql("delete from " + table).update();
        }
        jdbc.sql(
                        """
                        update turn_state set game_now = null, turn_number = 0,
                            turn_running = false, turn_deadline = null, time_left_ms = null,
                            timer_stopped = false, ended_at = null
                        """)
                .update();
        jdbc.sql("update player set turn_ready = false, turn_away = false").update();
    }

    private static void reload(ApplicationContext spring) {
        spring.getBean(TurnStore.class).reload();
        spring.getBean(WorldService.class).reload();
        TurnLock lock = spring.getBean(TurnLock.class);
        lock.end(); // a test can stop in the middle of a turn
        if (!spring.getBean(TurnStore.class).active()) {
            spring.getBean(TurnEngine.class).step(); // forgets a turn that was asked for
        }
    }

    /** Runs the turn, whoever is ready. */
    public static void run(ApplicationContext spring) {
        TurnEngine engine = spring.getBean(TurnEngine.class);
        engine.request();
        assertThat(engine.step()).isTrue();
    }

    // ---- players ----

    /** Moves the player's village beside {@code other}, so ways take minutes instead of days. */
    static void moveNextTo(JdbcClient jdbc, TestPlayer player, TestPlayer other) throws Exception {
        Coordinates at = coordinates(other);
        int[] free = TestFields.freeFieldNear(jdbc, at.x(), at.y());
        jdbc.sql("update village set x = ?, y = ? where id = ?")
                .params(free[0], free[1], player.villageId)
                .update();
    }

    static Coordinates coordinates(TestPlayer player) throws Exception {
        String village = body(player.village());
        return new Coordinates(
                number(village, "$.x").intValue(), number(village, "$.y").intValue());
    }

    /** The column name is a constant of the tests, never user input. */
    static void setHomeUnits(JdbcClient jdbc, TestPlayer player, String column, int count) {
        jdbc.sql(
                        "update unit_stack set "
                                + column
                                + " = ? where home_village_id = ? and location_village_id = ?")
                .params(count, player.villageId, player.villageId)
                .update();
    }

    /** Out of the beginner protection for {@code before} already. */
    static void unprotect(JdbcClient jdbc, TestPlayer player, Instant now, Duration before) {
        jdbc.sql("update player set protected_until = ? where id = ?")
                .params(Timestamp.from(now.minus(before)), player.playerId)
                .update();
    }

    /** A market with merchants and resources to send. */
    static void stock(JdbcClient jdbc, TestPlayer player, Instant now) {
        jdbc.sql(
                        """
                        update village set b_market = 10, b_warehouse = 20, wood = 20000,
                            clay = 20000, iron = 20000, resources_updated_at = ? where id = ?
                        """)
                .params(Timestamp.from(now), player.villageId)
                .update();
    }
}
