package de.bannerfall.world;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import de.bannerfall.Browser;
import de.bannerfall.Host;
import de.bannerfall.IntegrationTest;
import de.bannerfall.MutableClock;
import de.bannerfall.TestPlayer;
import de.bannerfall.account.AccountService;
import de.bannerfall.account.RegisterRequest;
import de.bannerfall.npc.NpcBalanceSettings.Difficulty;
import de.bannerfall.npc.NpcDifficulty;
import de.bannerfall.victory.VictoryService;
import jakarta.persistence.EntityManager;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import java.util.function.UnaryOperator;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

/**
 * The worlds that seed codes make (02-game-rules §34). Every world of this test is created on an
 * empty map in a transaction that is rolled back, so the shared test world is as it was afterwards.
 */
@IntegrationTest
class SeedCodeWorldTest {

    private static final long SEED = 271_828_182_845L;

    @Autowired MockMvc mockMvc;
    @Autowired MutableClock clock;
    @Autowired Clock game;
    @Autowired JdbcClient jdbc;
    @Autowired WorldService worldService;
    @Autowired WorldInitializer initializer;
    @Autowired AccountService accounts;
    @Autowired VictoryService victory;
    @Autowired EntityManager entities;
    @Autowired ObjectMapper json;
    @Autowired PlatformTransactionManager transactions;

    /** Small enough to read, with everything that is placed: keeps, barbarians, lords, players. */
    private static WorldSettings small() {
        return WorldSettings.builder()
                .victoryMode(VictoryMode.KEEPS)
                .keepCount(2)
                .barbarianInitialCount(6)
                .npcLordCount(4)
                .barbariansPerNewPlayer(1)
                .build();
    }

    // ---- the golden world ----

    @Test
    void aSavedCodeGivesExactlyThisWorldForEver() {
        String code = "BF1-7X53-HSSX-3QCG-T9TD-GN";
        assertThat(new SeedCode(1, SEED, small(), 0).text()).isEqualTo(code);

        assertThat(world(code, 2, 1))
                .as(
                        """
                        The world of a saved seed code has changed: the placement, the start levels,
                        the lords' names or variants, or the order of the rolls. If that is wanted,
                        raise SeedCode.VERSION by one, so the setup says that an older code gives
                        another map, and only then put the new list here.
                        """)
                .containsExactly(
                        "50|47 keep, mines 10 10 10, wall 10, 952 points",
                        "50|53 keep, mines 10 10 10, wall 10, 952 points",
                        "33|49 barbarians, mines 2 4 4, wall 0, 128 points",
                        "26|37 barbarians, mines 5 3 5, wall 0, 156 points",
                        "73|32 barbarians, mines 2 1 1, wall 2, 97 points",
                        "50|73 barbarians, mines 1 4 3, wall 0, 112 points",
                        "58|59 barbarians, mines 4 3 4, wall 0, 136 points",
                        "30|41 barbarians, mines 1 3 2, wall 2, 112 points",
                        "57|50 lord Baron Osric VULTURE, mines 1 1 1, wall 0, 39 points",
                        "54|44 barbarians, mines 4 4 5, wall 2, 172 points",
                        "51|62 lord Lord Aldric HOTHEAD, mines 1 1 1, wall 0, 39 points",
                        "45|57 barbarians, mines 5 3 5, wall 1, 164 points",
                        "44|42 lord Dame Isolde PROTECTOR, mines 1 1 1, wall 0, 39 points",
                        "42|45 barbarians, mines 5 3 2, wall 1, 137 points",
                        "61|44 lord Lady Ermengard SETTLER, mines 1 1 1, wall 0, 39 points",
                        "57|47 barbarians, mines 2 3 2, wall 1, 110 points",
                        "62|55 player Early0, mines 1 1 1, wall 0, 39 points",
                        "66|52 barbarians, mines 5 1 4, wall 1, 139 points",
                        "38|47 player Early1, mines 1 1 1, wall 0, 39 points",
                        "35|44 barbarians, mines 5 5 1, wall 1, 149 points",
                        "62|57 player Later0, mines 1 1 1, wall 0, 39 points",
                        "65|59 barbarians, mines 4 4 4, wall 1, 153 points");
    }

    // ---- two worlds from one code ----

    @Test
    void twoWorldsFromOneCodeAreTheSameVillageByVillage() {
        WorldSettings big =
                WorldSettings.builder()
                        .mapSpread(MapSpread.WIDE)
                        .mapSize(130)
                        .npcLordCount(35)
                        .barbarianInitialCount(80)
                        .barbarianWallsEnabled(true)
                        .build();
        String code = new SeedCode(SeedCode.VERSION, SEED, big, 0).text();

        List<String> first = world(code, 3, 2);

        assertThat(first).hasSizeGreaterThan(200);
        assertThat(world(code, 3, 2)).isEqualTo(first);
        assertThat(world(new SeedCode(SeedCode.VERSION, SEED + 1, big, 0).text(), 3, 2))
                .isNotEqualTo(first);
    }

    @Test
    void oneLordMoreLeavesTheOthersWhereTheyWere() {
        List<String> four = world(new SeedCode(1, SEED, small(), 0).text(), 0, 0);
        List<String> five =
                world(
                        new SeedCode(1, SEED, small().toBuilder().npcLordCount(5).build(), 0)
                                .text(),
                        0,
                        0);

        assertThat(five).hasSize(four.size() + 2).startsWith(four.toArray(String[]::new));
    }

    @Test
    void lordsTheMapHasNoRoomForAreSkippedTheSameWayEveryTime() {
        WorldSettings tiny =
                small().toBuilder().mapSize(20).npcLordCount(40).barbarianInitialCount(10).build();
        String code = new SeedCode(1, SEED, tiny, 0).text();

        List<String> first = world(code, 2, 0);

        assertThat(first.stream().filter(line -> line.contains("lord")).count()).isLessThan(40);
        assertThat(world(code, 2, 0)).isEqualTo(first);
    }

    // ---- the code of a world ----

    @Test
    void aWorldShowsTheCodeItCameFrom() {
        String code = new SeedCode(1, SEED, small(), 0).text();

        inAFreshWorld(() -> {
            save(code, settings -> settings);
            assertThat(worldService.seedCode()).isEqualTo(code);
            open(1);
            assertThat(worldService.seedCode()).isEqualTo(code);
            return null;
        });
    }

    @Test
    void whatMadeTheMapStaysInTheCodeWhenTheHostChangesItLater() {
        String code = new SeedCode(1, SEED, small(), 0).text();

        inAFreshWorld(() -> {
            save(code, settings -> settings);
            open(0);
            save(
                    null,
                    settings -> {
                        settings.put("speed", 3);
                        settings.put("barbariansPerNewPlayer", 9);
                        settings.put("barbarianWallsEnabled", true);
                        settings.put("victoryMode", "NONE");
                        return settings;
                    });

            SeedCode now = SeedCode.parse(worldService.seedCode());

            assertThat(now.settings()).isEqualTo(small().withSpeed(3));
            return null;
        });
    }

    @Test
    void aBlitzKeepsItsLength() {
        inAFreshWorld(() -> {
            WorldSettings blitz = small().toBuilder().mode(WorldMode.BLITZ).restEndHour(23).build();
            save(new SeedCode(1, SEED, blitz, 0).text(), settings -> settings);
            victory.setEndsAt(clock.instant().plus(Duration.ofHours(52)));
            clock.advance(Duration.ofSeconds(40)); // the worker comes a moment late
            open(0);

            assertThat(SeedCode.parse(worldService.seedCode()).blitzMinutes()).isEqualTo(52 * 60);
            return null;
        });
    }

    @Test
    void aWorldInTurnsBeginsAtOneMomentHoweverLongItsCreationTakes() {
        WorldSettings turns = small().toBuilder().mode(WorldMode.TURNS).build();

        inAFreshWorld(() -> {
            save(new SeedCode(1, SEED, turns, 0).text(), settings -> settings);
            clock.tick(Duration.ofMillis(3));
            try {
                open(1);
            } finally {
                clock.tick(Duration.ZERO);
            }
            assertThat(
                            jdbc.sql(
                                            """
                                            select distinct e.due_at = t.game_now
                                            from game_event e, turn_state t
                                            where e.kind = 'NPC_THINK'
                                            """)
                                    .query(Boolean.class)
                                    .list())
                    .as("the lords' first rounds belong to the first turn")
                    .containsExactly(true);
            assertThat(game.instant()).isBefore(clock.instant());
            return null;
        });

        assertThat(game.instant()).as("rolled back").isEqualTo(clock.instant());
    }

    @Test
    void theCustomDifficultyComesAlong() {
        Difficulty custom =
                new Difficulty(1.5, 0.2, 1.1, 2, 5, 6, false, true, "22:15", "06:45", 0.5, false);
        String code =
                new SeedCode(
                                1,
                                SEED,
                                small().toBuilder()
                                        .npcDifficulty(NpcDifficulty.CUSTOM)
                                        .npcCustom(custom)
                                        .build(),
                                0)
                        .text();

        inAFreshWorld(() -> {
            save(code, settings -> settings);
            assertThat(worldService.storedNpcCustom()).isEqualTo(custom);
            worldService.updateNpcSettings(NpcDifficulty.CUSTOM, null);
            entities.flush();
            assertThat(worldService.seedCode()).isEqualTo(code);
            return null;
        });
    }

    @Test
    void anEmptyCodeDrawsANewSeedAndKeepsTheSettings() {
        String code = new SeedCode(1, SEED, small(), 0).text();

        inAFreshWorld(() -> {
            save(code, settings -> settings);
            save(
                    null,
                    settings -> {
                        settings.put("seedCode", "");
                        return settings;
                    });

            SeedCode now = SeedCode.parse(worldService.seedCode());

            assertThat(now.seed()).isNotEqualTo(SEED);
            assertThat(now.settings()).isEqualTo(small());
            return null;
        });
    }

    @Test
    void anOpenWorldTakesNoCode() {
        inAFreshWorld(() -> {
            save(new SeedCode(1, SEED, small(), 0).text(), settings -> settings);
            open(0);
            try {
                host().put(
                                "/api/admin/world-settings",
                                request(
                                        "{\"seedCode\":\"%s\"}"
                                                .formatted(new SeedCode(1, 5, small(), 0).text())))
                        .andExpect(status().isConflict())
                        .andExpect(jsonPath("$.code").value("WORLD_ALREADY_OPEN"));
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
            return null;
        });
    }

    @Test
    void aNewWorldGetsARandomSeedOnceAndAnOldWorldNone() {
        inAFreshWorld(() -> {
            jdbc.sql("update world_settings set world_seed = null").update();
            entities.clear();
            assertThat(worldService.seedCode()).isNull();
            worldService.ensureSeed();
            String drawn = worldService.seedCode();
            assertThat(drawn).startsWith("BF1-");
            worldService.ensureSeed();
            assertThat(worldService.seedCode()).isEqualTo(drawn);

            // created before there were seeds
            entities.flush();
            jdbc.sql("update world_settings set world_seed = null, initialized_at = now()")
                    .update();
            entities.clear();
            worldService.ensureSeed();
            assertThat(worldService.seedCode()).isNull();
            return null;
        });
    }

    // ---- who sees it ----

    @Test
    void playersSeeTheCodeOnlyOnceTheWorldHasEnded() {
        String code = new SeedCode(1, SEED, small(), 0).text();

        inAFreshWorld(() -> {
            save(code, settings -> settings);
            open(0);
            assertThat(victory.victory().seedCode()).isNull();

            worldService.markEnded(clock.instant());
            entities.flush();
            worldService.reload();

            assertThat(victory.victory().seedCode()).isEqualTo(code);
            return null;
        });
    }

    @Test
    void theAdminEndpointsAreForTheHostOnly() throws Exception {
        TestPlayer player = TestPlayer.register(mockMvc);

        player.browser.get("/api/admin/seed-code").andExpect(status().isForbidden());
        Browser.open(mockMvc).get("/api/admin/seed-code").andExpect(status().isUnauthorized());
        // the shared test world was created without a seed
        host().get("/api/admin/seed-code")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").isEmpty());
    }

    @Test
    void thePreviewAnswersTheSettingsAndChangesNothing() throws Exception {
        WorldSettings before = worldService.settings();
        String code = new SeedCode(2, SEED, small(), 0).text();

        host().post(
                        "/api/admin/seed-code/preview",
                        "{\"code\":\" %s \"}".formatted(code.toLowerCase()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(code))
                .andExpect(jsonPath("$.sameMap").value(false))
                .andExpect(jsonPath("$.settings.victoryMode").value("KEEPS"))
                .andExpect(jsonPath("$.settings.npcLordCount").value(4))
                .andExpect(jsonPath("$.settings.name").value(before.name()))
                .andExpect(jsonPath("$.settings.inviteCode").value(before.inviteCode()));
        host().post("/api/admin/seed-code/preview", "{\"code\":\"BF1-XXXX\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("SEED_CODE_INVALID"));

        worldService.reload();
        assertThat(worldService.settings()).isEqualTo(before);
    }

    // ---- helpers ----

    /**
     * The villages of the world the host makes with {@code code} in the way the wizard does it, one
     * line each in the order they were placed.
     *
     * @param waiting players who registered before the opening
     * @param later players who register afterwards
     */
    private List<String> world(String code, int waiting, int later) {
        return inAFreshWorld(() -> {
            save(code, settings -> settings);
            open(waiting);
            for (int i = 0; i < later; i++) {
                register("Later" + i);
            }
            entities.flush();
            return villages();
        });
    }

    private <T> T inAFreshWorld(Supplier<T> test) {
        try {
            return new TransactionTemplate(transactions)
                    .execute(status -> {
                        status.setRollbackOnly();
                        jdbc.sql(
                                        "truncate table game_event, npc_brain, unit_stack,"
                                                + " village, player, account, guild cascade")
                                .update();
                        jdbc.sql(
                                        "update world_settings set pregame = true,"
                                                + " initialized_at = null, opens_at = null,"
                                                + " ends_at = null, world_seed = 1,"
                                                + " created_code = null, players_placed = 0")
                                .update();
                        entities.clear();
                        worldService.reload();
                        return test.get();
                    });
        } finally {
            worldService.reload();
        }
    }

    private void open(int waiting) {
        for (int i = 0; i < waiting; i++) {
            register("Early" + i);
        }
        initializer.open();
        entities.flush();
        worldService.reload();
    }

    private void register(String name) {
        accounts.register(
                new RegisterRequest(
                        name, "correct horse battery", worldService.settings().inviteCode()));
    }

    /** Previews the code and sends what it answers, like the wizard. */
    private void save(String code, UnaryOperator<Map<String, Object>> change) {
        try {
            String settings;
            if (code == null) {
                settings = content(host().get("/api/admin/world-settings"));
            } else {
                String preview =
                        content(
                                host().post(
                                                "/api/admin/seed-code/preview",
                                                "{\"code\":\"%s\"}".formatted(code)));
                settings = json.writeValueAsString(JsonPath.read(preview, "$.settings"));
            }
            Map<String, Object> body = new LinkedHashMap<>(JsonPath.read(settings, "$"));
            body.put("seedCode", code);
            host().put("/api/admin/world-settings", json.writeValueAsString(change.apply(body)))
                    .andExpect(status().isOk());
            entities.flush();
            worldService.reload();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** The stored settings with the fields of {@code extra}. */
    private String request(String extra) throws Exception {
        Map<String, Object> body =
                new LinkedHashMap<>(
                        JsonPath.read(content(host().get("/api/admin/world-settings")), "$"));
        body.putAll(JsonPath.read(extra, "$"));
        return json.writeValueAsString(body);
    }

    private static String content(org.springframework.test.web.servlet.ResultActions actions)
            throws Exception {
        return actions.andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    private Host host() {
        return new Host(mockMvc);
    }

    private List<String> villages() {
        List<String> lines = new ArrayList<>();
        jdbc.sql(
                        """
                        select v.x, v.y, v.keep, v.points, v.b_woodcutter, v.b_clay_pit, v.b_iron_mine,
                               v.b_wall, p.name, b.template
                        from village v
                        left join player p on p.id = v.player_id
                        left join npc_brain b on b.player_id = p.id
                        order by v.id
                        """)
                .query((rs, row) -> {
                    String name = rs.getString("name");
                    String template = rs.getString("template");
                    String who =
                            rs.getBoolean("keep")
                                    ? "keep"
                                    : name == null
                                            ? "barbarians"
                                            : template == null
                                                    ? "player " + name
                                                    : "lord %s %s".formatted(name, template);
                    return "%d|%d %s, mines %d %d %d, wall %d, %d points"
                            .formatted(
                                    rs.getInt("x"),
                                    rs.getInt("y"),
                                    who,
                                    rs.getInt("b_woodcutter"),
                                    rs.getInt("b_clay_pit"),
                                    rs.getInt("b_iron_mine"),
                                    rs.getInt("b_wall"),
                                    rs.getInt("points"));
                })
                .list()
                .forEach(lines::add);
        return lines;
    }
}
