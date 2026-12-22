package de.bannerfall.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import de.bannerfall.IntegrationTest;
import de.bannerfall.MutableClock;
import de.bannerfall.TestPlayer;
import de.bannerfall.abuse.InvariantCheck;
import de.bannerfall.common.Coordinates;
import de.bannerfall.gamedata.BuildingType;
import de.bannerfall.gamedata.UnitType;
import de.bannerfall.world.WorldService;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;

/**
 * The invariant check stays quiet for the states the game itself produces (builds, recruits,
 * attacks, support, trade, an offer) and notices a missing event. The database is shared with other
 * tests, so this compares the counts before and after.
 */
@IntegrationTest
class InvariantCheckTest {

    @Autowired MockMvc mockMvc;
    @Autowired JdbcClient jdbc;
    @Autowired MutableClock clock;
    @Autowired InvariantCheck invariants;
    @Autowired WorldService worldService;

    private TestPlayer alice;
    private TestPlayer bob;
    private Coordinates bobAt;

    @BeforeEach
    void setUp() throws Exception {
        alice = TestPlayer.register(mockMvc);
        bob = TestPlayer.register(mockMvc);
        bobAt = Fixture.coordinates(bob);
        Fixture.richVillage(jdbc, alice.villageId);
        Fixture.richVillage(jdbc, bob.villageId);
        Fixture.endProtection(jdbc, bob.playerId, clock.instant().minusSeconds(1));
    }

    @Test
    void whatTheGameDoesIsNotAProblemAndAMissingEventIs() throws Exception {
        Map<String, Integer> before = counts();

        alice.enqueue(BuildingType.WAREHOUSE).andExpect(status().isCreated());
        alice.enqueue(BuildingType.FARM).andExpect(status().isCreated());
        alice.enqueue(BuildingType.WAREHOUSE).andExpect(status().isCreated());
        alice.recruit(UnitType.SPEARMAN, 5).andExpect(status().isCreated());
        Fixture.setHomeUnits(jdbc, alice.villageId, "u_spearman", 20);
        alice.command("SUPPORT", bobAt, "{\"SPEARMAN\":5}").andExpect(status().isCreated());
        alice.command("ATTACK", bobAt, "{\"SPEARMAN\":10}").andExpect(status().isCreated());
        alice.browser
                .post(
                        alice.villagePath() + "/transports",
                        "{\"target\":{\"x\":%d,\"y\":%d},\"wood\":100,\"clay\":0,\"iron\":0}"
                                .formatted(bobAt.x(), bobAt.y()))
                .andExpect(status().isCreated());
        alice.browser
                .post(
                        alice.villagePath() + "/offers",
                        """
                        {"offerResource":"WOOD","offerAmount":1000,"wantResource":"CLAY",
                         "wantAmount":1000,"count":1}\
                        """)
                .andExpect(status().isCreated());
        alice.browser
                .post(
                        alice.villagePath() + "/farm-targets",
                        "{\"target\":{\"x\":%d,\"y\":%d},\"units\":{\"SPEARMAN\":5}}"
                                .formatted(bobAt.x(), bobAt.y()))
                .andExpect(status().isCreated());
        assertThat(counts()).isEqualTo(before);

        // a farm entry the API never makes: a noble in the template
        jdbc.sql("update farm_target set u_noble = 1 where village_id = ?")
                .param(alice.villageId)
                .update();
        assertThat(counts("BAD_FARM_TARGET")).isEqualTo(before.get("BAD_FARM_TARGET") + 1);
        jdbc.sql("update farm_target set u_noble = 0 where village_id = ?")
                .param(alice.villageId)
                .update();

        // an entry that uses a template but sends other units
        alice.browser
                .put("/api/farm-templates/A", "{\"units\":{\"SPEARMAN\":5}}")
                .andExpect(status().isOk());
        jdbc.sql(
                        "update farm_target set template_id = (select id from farm_template"
                                + " where player_id = ?) where village_id = ?")
                .params(alice.playerId, alice.villageId)
                .update();
        assertThat(counts()).isEqualTo(before);
        jdbc.sql("update farm_target set u_spearman = 6 where village_id = ?")
                .param(alice.villageId)
                .update();
        assertThat(counts("BAD_FARM_TARGET")).isEqualTo(before.get("BAD_FARM_TARGET") + 1);
        jdbc.sql("update farm_target set u_spearman = 5 where village_id = ?")
                .param(alice.villageId)
                .update();

        deleteEventOf("movement", "MOVEMENT_ARRIVE", alice.villageId, "home_village_id");
        assertThat(counts("MOVEMENT_WITHOUT_EVENT"))
                .isEqualTo(before.get("MOVEMENT_WITHOUT_EVENT") + 2);

        jdbc.sql(
                        """
                        delete from game_event where kind = 'BUILD_COMPLETE' and ref_id in
                            (select id from build_order where village_id = ?)
                        """)
                .param(alice.villageId)
                .update();
        assertThat(counts("BUILD_ORDER_WITHOUT_EVENT"))
                .isEqualTo(before.get("BUILD_ORDER_WITHOUT_EVENT") + 3);

        jdbc.sql(
                        """
                        delete from game_event where kind = 'TRADE_ARRIVE' and ref_id in
                            (select id from trade_transport where source_village_id = ?)
                        """)
                .param(alice.villageId)
                .update();
        assertThat(counts("TRANSPORT_WITHOUT_EVENT"))
                .isEqualTo(before.get("TRANSPORT_WITHOUT_EVENT") + 1);
    }

    @Test
    void anArmyABuildOrderOrATransportWhoseEventWasGivenUpIsAProblem() throws Exception {
        Fixture.setHomeUnits(jdbc, alice.villageId, "u_spearman", 20);
        alice.enqueue(BuildingType.WAREHOUSE).andExpect(status().isCreated());
        alice.command("ATTACK", bobAt, "{\"SPEARMAN\":10}").andExpect(status().isCreated());
        alice.browser
                .post(
                        alice.villagePath() + "/transports",
                        "{\"target\":{\"x\":%d,\"y\":%d},\"wood\":100,\"clay\":0,\"iron\":0}"
                                .formatted(bobAt.x(), bobAt.y()))
                .andExpect(status().isCreated());
        Map<String, Integer> before = counts();

        giveUpEventOf("movement", "MOVEMENT_ARRIVE", "home_village_id");
        giveUpEventOf("build_order", "BUILD_COMPLETE", "village_id");
        giveUpEventOf("trade_transport", "TRADE_ARRIVE", "source_village_id");

        Map<String, Integer> expected = new HashMap<>(before);
        for (String kind :
                List.of(
                        "MOVEMENT_EVENT_FAILED",
                        "BUILD_ORDER_EVENT_FAILED",
                        "TRANSPORT_EVENT_FAILED")) {
            expected.merge(kind, 1, Integer::sum);
        }
        assertThat(counts()).isEqualTo(expected);
    }

    @Test
    void aRecurringEventThatIsMissingInARunningWorldIsAProblem() {
        long lord =
                jdbc.sql(
                                """
                                insert into player (name, npc, village_count, protected_until,
                                                    created_at)
                                values ('Invariant lord', true, 1, now(), now()) returning id
                                """)
                        .query(Long.class)
                        .single();
        try {
            jdbc.sql(
                            """
                            delete from game_event where status = 'PENDING' and kind in
                                ('BARBARIAN_GROWTH', 'VICTORY_CHECK', 'STORAGE_CHECK')
                            """)
                    .update();
            // a round that was given up is as good as none
            event("NPC_THINK", lord, "FAILED");
            assertThat(missing())
                    .contains(
                            "BARBARIAN_GROWTH",
                            "VICTORY_CHECK",
                            "STORAGE_CHECK",
                            "NPC_THINK of player " + lord);

            world("barbarian_growth_enabled = false, barbarian_walls_enabled = false");
            assertThat(missing()).doesNotContain("BARBARIAN_GROWTH").contains("VICTORY_CHECK");
            world("barbarian_walls_enabled = true"); // the same rounds build the walls
            assertThat(missing()).contains("BARBARIAN_GROWTH");

            event("BARBARIAN_GROWTH", null, "PENDING");
            event("VICTORY_CHECK", null, "PENDING");
            event("STORAGE_CHECK", null, "PENDING");
            event("NPC_THINK", lord, "PENDING");
            assertThat(missing())
                    .doesNotContain(
                            "BARBARIAN_GROWTH",
                            "VICTORY_CHECK",
                            "STORAGE_CHECK",
                            "NPC_THINK of player " + lord);

            // nothing runs in a world that has ended or sleeps
            jdbc.sql("delete from game_event where ref_id = ? or kind = 'VICTORY_CHECK'")
                    .param(lord)
                    .update();
            world("ended_at = now()");
            assertThat(missing()).isEmpty();
            world("ended_at = null, asleep_since = '2020-01-01'");
            assertThat(missing()).isEmpty();
        } finally {
            world(
                    "ended_at = null, asleep_since = null, barbarian_growth_enabled = true,"
                            + " barbarian_walls_enabled = false");
            jdbc.sql(
                            """
                            delete from game_event where ref_id = ? or kind in
                                ('BARBARIAN_GROWTH', 'VICTORY_CHECK', 'STORAGE_CHECK')
                            """)
                    .param(lord)
                    .update();
            jdbc.sql("delete from player where id = ?").param(lord).update();
        }
    }

    private void world(String change) {
        jdbc.sql("update world_settings set " + change).update();
        worldService.reload();
    }

    private void event(String kind, Long refId, String status) {
        jdbc.sql(
                        """
                        insert into game_event (kind, ref_id, due_at, status, attempts, created_at)
                        values (?, ?, '9999-01-01', ?, 0, now())
                        """)
                .params(kind, refId, status)
                .update();
    }

    /** The examples of the missing recurring events. */
    private List<String> missing() {
        return invariants.run().problems().stream()
                .filter(p -> p.kind().equals("RECURRING_EVENT_MISSING"))
                .flatMap(p -> p.examples().stream())
                .toList();
    }

    /** What the worker does after the last failed attempt. */
    private void giveUpEventOf(String table, String kind, String column) {
        jdbc.sql(
                        "update game_event set status = 'FAILED', processed_at = now() where kind ="
                                + " ? and ref_id in (select id from "
                                + table
                                + " where "
                                + column
                                + " = ?)")
                .params(kind, alice.villageId)
                .update();
    }

    /** Deletes the pending arrival of the village's movements. */
    private void deleteEventOf(String table, String kind, long villageId, String column) {
        jdbc.sql(
                        "delete from game_event where kind = ? and ref_id in (select id from "
                                + table
                                + " where "
                                + column
                                + " = ?)")
                .params(kind, villageId)
                .update();
    }

    private int counts(String kind) {
        return counts().getOrDefault(kind, 0);
    }

    /** Problem kind to count, of a fresh run; kinds without a problem are 0. */
    private Map<String, Integer> counts() {
        Map<String, Integer> counts = new HashMap<>();
        for (String kind :
                List.of(
                        "NEGATIVE_RESOURCES",
                        "LOYALTY_OUT_OF_RANGE",
                        "LEVEL_OUT_OF_RANGE",
                        "RESOURCES_ABOVE_CAPACITY",
                        "NEGATIVE_UNITS",
                        "BAD_FARM_TARGET",
                        "MOVEMENT_WITHOUT_EVENT",
                        "BUILD_ORDER_WITHOUT_EVENT",
                        "TRANSPORT_WITHOUT_EVENT",
                        "MOVEMENT_EVENT_FAILED",
                        "BUILD_ORDER_EVENT_FAILED",
                        "TRANSPORT_EVENT_FAILED",
                        "STACK_WITHOUT_VILLAGE")) {
            counts.put(kind, 0);
        }
        invariants.run().problems().forEach(p -> counts.put(p.kind(), (int) (int) p.count()));
        return counts;
    }
}
