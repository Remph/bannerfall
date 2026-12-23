package de.bannerfall.npc;

import de.bannerfall.IntegrationTest;
import de.bannerfall.turn.TurnStore;
import de.bannerfall.turn.TurnWorld;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;

/**
 * A round in turns (02-game-rules §35) with lords only, from its opening to its last turn: at which
 * turn the lords have their first noble and conquer, how far apart they end, how long a turn takes
 * to run. {@code -PsimTurns} (40), {@code -PsimSpeed} (2) and {@code -PsimFarmsPerRound} change it,
 * the other knobs are those of {@link NpcSimulationTest}. The targets are printed; only its hard
 * rules fail a run.
 */
@Tag("simulation")
@IntegrationTest
class NpcSimulationTurnsTest extends NpcSimulationTest {

    private static final double SPEED =
            Double.parseDouble(System.getProperty("simulation.speed", "2"));
    private static final int LORDS = Integer.getInteger("simulation.lords", 6);
    private static final int TURNS = Integer.getInteger("simulation.turns", 40);

    @Autowired ApplicationContext spring;
    @Autowired TurnStore turns;

    private final Map<Long, Integer> firstNoble = new TreeMap<>();
    private final List<String> curve = new ArrayList<>();
    private final List<Long> millis = new ArrayList<>();
    private Instant start;

    @AfterEach
    void closeTheRound() {
        TurnWorld.close(spring);
    }

    @Override
    int days() {
        return TURNS;
    }

    @Override
    Duration sample() {
        return Duration.ofDays(1);
    }

    @Override
    void scenarioSettings() {
        jdbc.sql("truncate table world_result, world_result_side").update();
        jdbc.sql(
                        """
                        update world_settings set mode = 'TURNS', turn_pace = 'TABLE',
                            turn_minutes = 4, turn_limit = ?, start_level = 'TOWN', speed = ?,
                            npc_lord_count = ?, beginner_protection_hours = 120,
                            build_queue_size = 20, build_queue_max = 30,
                            night_bonus_enabled = false, victory_mode = 'DOMINATION',
                            domination_percent = 60, ends_at = null, ended_at = null
                        """)
                .param(TURNS)
                .param(SPEED)
                .param(LORDS)
                .update();
    }

    @Override
    void scenarioStart(List<Long> humans, Instant start) {
        this.start = start;
    }

    /** One turn. The real clock follows the game's, so the tables of the base read the game's. */
    @Override
    void advance(Instant end) {
        long from = System.nanoTime();
        TurnWorld.run(spring);
        millis.add((System.nanoTime() - from) / 1_000_000);
        clock.set(turns.current().gameNow());
    }

    @Override
    void scenarioStep(Instant now) {
        int turn = millis.size();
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
            firstNoble.putIfAbsent(lord, turn);
        }
        if (turn % 4 == 0) {
            curve.add(String.format(Locale.ROOT, "  turn %2d: %s", turn, standings()));
        }
    }

    @Override
    String scenarioLines() {
        List<String> conquests =
                jdbc.sql(
                                "select player_id, happened_at from report where kind = 'CONQUEST'"
                                        + " order by happened_at, id")
                        .query((rs, row) ->
                                rs.getLong(1) + "@" + turnOf(rs.getTimestamp(2).toInstant()))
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
        return String.format(
                Locale.ROOT,
                """

                Round in turns, speed %s, %d turns played of %d:
                  first noble per lord (lord=turn): %s (target 10 to 18)
                  conquests (lord@turn): %s (target: the first by 28)
                  weakest lord: %.2f of the median points (target 0.50)
                  a turn took %.0f ms on average, %d at most (target: 3000 on average)
                Points/villages by lord:
                %s
                """,
                SPEED,
                millis.size(),
                TURNS,
                firstNoble,
                conquests,
                weakest,
                millis.stream().mapToLong(Long::longValue).average().orElse(0),
                millis.stream().mapToLong(Long::longValue).max().orElse(0),
                String.join("\n", curve));
    }

    @Test
    void lordsOnly() throws Exception {
        run("turns lords only", 0);
    }

    private long turnOf(Instant at) {
        return Duration.between(start, at).toDays() + 1;
    }

    private String standings() {
        return String.join(
                "  ",
                jdbc.sql(
                                "select id || ' ' || points || '/' || village_count from player"
                                        + " where npc order by id")
                        .query(String.class)
                        .list());
    }
}
