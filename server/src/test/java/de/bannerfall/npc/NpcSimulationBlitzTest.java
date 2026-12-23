package de.bannerfall.npc;

import de.bannerfall.IntegrationTest;
import de.bannerfall.victory.VictoryService;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * A Blitz of the setup wizard (02-game-rules §33.1) from its opening to its end: when the lords
 * have their first noble, when they conquer, how far apart they end. The nights are off, because
 * nothing happens in them: every hour of the run is a played one, 34 of them ({@code -PsimHours}).
 * {@code -PsimSpeed} and {@code -PsimUnitSpeed} change the pace, the other knobs are those of
 * {@link NpcSimulationTest}. The targets are printed; only its hard rules fail a run.
 */
@Tag("simulation")
@IntegrationTest
class NpcSimulationBlitzTest extends NpcSimulationTest {

    private static final double SPEED =
            Double.parseDouble(System.getProperty("simulation.speed", "48"));
    private static final double UNIT_SPEED =
            Double.parseDouble(System.getProperty("simulation.unitSpeed", "0.4"));
    private static final int LORDS = Integer.getInteger("simulation.lords", 4);
    private static final int HOURS = Integer.getInteger("simulation.hours", 34);
    private static final int THINK = Integer.getInteger("simulation.thinkMinutes", 20);
    private static final Duration LOOK = Duration.ofMinutes(10);

    @Autowired VictoryService victory;
    @Autowired PlatformTransactionManager transactions;

    private final Map<Long, Double> firstNoble = new TreeMap<>();
    private final List<String> curve = new ArrayList<>();
    private Instant start;
    private Instant nextLook;
    private int looks;

    @Override
    void scenarioSettings() {
        jdbc.sql("truncate table world_result, world_result_side").update();
        jdbc.sql(
                        """
                        update world_settings set mode = 'BLITZ', rest_start_hour = 0,
                            rest_end_hour = 0, start_level = 'TOWN', speed = ?, unit_speed = ?,
                            npc_lord_count = ?, npc_think_minutes = ?, map_size = 80,
                            map_spread = 'CLOSE', noble_max_distance = 56,
                            barbarian_initial_count = 20, barbarian_walls_enabled = false,
                            beginner_protection_hours = 3, cancel_window_seconds = 60,
                            build_queue_size = 10, build_queue_max = 20, guilds_enabled = true,
                            npc_guilds_enabled = false, night_bonus_enabled = false,
                            victory_mode = 'DOMINATION', domination_percent = 60,
                            victory_hold_hours = 2, ends_at = null, ended_at = null
                        """)
                .param(SPEED)
                .param(UNIT_SPEED)
                .param(LORDS)
                .param(THINK)
                .update();
    }

    @Override
    Duration sample() {
        return LOOK;
    }

    @Override
    void scenarioStart(List<Long> humans, Instant start) {
        this.start = start;
        this.nextLook = start;
        new TransactionTemplate(transactions)
                .executeWithoutResult(
                        status -> victory.setEndsAt(start.plus(Duration.ofHours(HOURS))));
    }

    @Override
    void scenarioStep(Instant now) {
        if (now.isBefore(nextLook)) {
            return;
        }
        nextLook = now.plus(LOOK);
        double hour = hours(now);
        for (long lord :
                jdbc.sql(
                                """
                                select v.player_id from unit_stack u
                                    join village v on v.id = u.home_village_id
                                    join player p on p.id = v.player_id
                                    where p.npc and u.u_noble > 0
                                union select m.owner_player_id from movement m
                                    join player p on p.id = m.owner_player_id
                                    where p.npc and m.u_noble > 0
                                """)
                        .query(Long.class)
                        .list()) {
            firstNoble.putIfAbsent(lord, hour);
        }
        if (looks++ % 12 == 0) {
            curve.add(String.format(Locale.ROOT, "  h %4.1f: %s", hour, standings()));
        }
    }

    @Override
    String scenarioLines() {
        List<String> conquests =
                jdbc.sql(
                                "select player_id, happened_at from report where kind = 'CONQUEST'"
                                        + " order by happened_at, id")
                        .query((rs, row) ->
                                String.format(
                                        Locale.ROOT,
                                        "%d@%.1f",
                                        rs.getLong(1),
                                        hours(rs.getTimestamp(2).toInstant())))
                        .list();
        List<Integer> points =
                jdbc.sql("select points from player where npc order by points")
                        .query(Integer.class)
                        .list();
        double median =
                points.isEmpty()
                        ? 0
                        : (points.get((points.size() - 1) / 2) + points.get(points.size() / 2))
                                / 2.0;
        double weakest = median == 0 ? 0 : points.getFirst() / median;
        Timestamp ended =
                jdbc.sql("select ended_at from world_settings")
                        .query((rs, row) -> rs.getTimestamp(1))
                        .single();
        return String.format(
                Locale.ROOT,
                """

                Blitz, speed %s, unit speed %s, a round every %d min of game time (played hours):
                  first noble per lord: %s (target 8 to 14)
                  conquests (lord@hour): %s (target: the first by 20)
                  weakest lord: %.2f of the median points (target 0.50)
                  ended at hour %s of %d
                Points/villages by player (H = human):
                %s
                  end:    %s
                """,
                SPEED,
                UNIT_SPEED,
                THINK,
                firstNoble,
                conquests,
                weakest,
                ended == null ? "-" : String.format(Locale.ROOT, "%.1f", hours(ended.toInstant())),
                HOURS,
                String.join("\n", curve),
                standings());
    }

    @Test
    void lordsOnly() throws Exception {
        run("blitz lords only", 0);
    }

    @Test
    void withTwoSleepingHumans() throws Exception {
        run("blitz two sleeping humans", 2);
    }

    private double hours(Instant at) {
        return Duration.between(start, at).toSeconds() / 3600.0;
    }

    private String standings() {
        return String.join(
                "  ",
                jdbc.sql(
                                "select case when npc then '' else 'H' end || id || ' ' || points"
                                        + " || '/' || village_count from player order by id")
                        .query(String.class)
                        .list());
    }
}
