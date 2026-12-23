package de.bannerfall.world;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import de.bannerfall.Browser;
import de.bannerfall.Host;
import de.bannerfall.IntegrationTest;
import de.bannerfall.MutableClock;
import de.bannerfall.SentMessages;
import de.bannerfall.barbarian.BarbarianService;
import de.bannerfall.common.Coordinates;
import de.bannerfall.event.EventProcessor;
import de.bannerfall.event.EventScheduler;
import de.bannerfall.npc.NpcLordService;
import de.bannerfall.player.PlayerRepository;
import de.bannerfall.statistics.StatisticsService;
import de.bannerfall.turn.TurnStore;
import de.bannerfall.victory.VictoryService;
import de.bannerfall.village.SpawnService;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * The pre-game (02-game-rules §1b): registration without a village, the closed game API, the host's
 * controls and the opening that creates the villages. The shared test world is put into the
 * pre-game for each test and back to its normal state afterwards.
 */
@IntegrationTest
class PregameFlowTest {

    @Autowired TurnStore turns;
    @Autowired StatisticsService statistics;
    @Autowired MockMvc mockMvc;
    @Autowired MutableClock clock;
    @Autowired JdbcClient jdbc;
    @Autowired EventProcessor processor;
    @Autowired WorldService worldService;
    @Autowired WorldInitializer initializer;
    @Autowired SentMessages sent;
    @Autowired BarbarianService barbarians;
    @Autowired NpcLordService npcLords;
    @Autowired EventScheduler scheduler;
    @Autowired WorldOpeningService opening;
    @Autowired SpawnService spawns;
    @Autowired PlayerRepository players;
    @Autowired VictoryService victory;
    @Autowired ApplicationEventPublisher events;
    @Autowired PlatformTransactionManager transactions;

    private Host host;
    private Timestamp initializedBefore;
    private int barbarianInitialBefore;
    private long newestVillageBefore;
    private int mapSizeBefore;

    @BeforeEach
    void enterPregame() {
        host = new Host(mockMvc);
        jdbc.sql("delete from game_event").update();
        initializedBefore =
                jdbc.sql("select initialized_at from world_settings")
                        .query((rs, row) -> Optional.ofNullable(rs.getTimestamp(1)))
                        .single()
                        .orElse(null);
        barbarianInitialBefore = worldService.settings().barbarianInitialCount();
        mapSizeBefore = worldService.settings().mapSize();
        newestVillageBefore =
                jdbc.sql("select coalesce(max(id), 0) from village").query(Long.class).single();
        jdbc.sql(
                        "update world_settings set pregame = true, opens_at = null, initialized_at"
                                + " = null, barbarian_initial_count = 3")
                .update();
        worldService.reload();
    }

    @AfterEach
    void backToNormal() {
        jdbc.sql("delete from game_event").update();
        // Free the map again. An opening gives a village to every player who has none (also the
        // ones other test classes left behind) and the shared test map has room for only
        // so many (WORLD_FULL): without this, the registrations of the tests that run after this
        // class fail.
        jdbc.sql("delete from unit_stack where home_village_id > ? or location_village_id > ?")
                .param(newestVillageBefore)
                .param(newestVillageBefore)
                .update();
        jdbc.sql("delete from village where id > ?").param(newestVillageBefore).update();
        jdbc.sql(
                        "update world_settings set pregame = false, opens_at = null,"
                                + " initialized_at = ?, barbarian_initial_count = ?,"
                                + " map_spread = 'NORMAL', nights_from = null, world_seed = null,"
                                + " created_code = null, players_placed = 0")
                .param(initializedBefore)
                .param(barbarianInitialBefore)
                .update();
        worldService.reload();
    }

    @Test
    void aPlayerRegistersWithoutAVillageAndSeesTheWorld() throws Exception {
        Browser player = Browser.open(mockMvc);
        player.register(Browser.uniqueUsername())
                .andExpect(jsonPath("$.villages").isEmpty())
                .andExpect(jsonPath("$.needsRespawn").value(false));

        // registering before the opening makes a Pioneer (02-game-rules §19)
        long playerId =
                JsonPath.<Number>read(
                                player.get("/api/me")
                                        .andReturn()
                                        .getResponse()
                                        .getContentAsString(),
                                "$.playerId")
                        .longValue();
        assertThat(
                        jdbc.sql(
                                        "select count(*) from player_achievement where player_id ="
                                                + " ? and achievement = 'PIONEER'")
                                .param(playerId)
                                .query(Long.class)
                                .single())
                .isEqualTo(1L);

        player.get("/api/me")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.villages").isEmpty())
                .andExpect(jsonPath("$.needsRespawn").value(false));
        player.get("/api/world")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phase").value("PREGAME"))
                .andExpect(jsonPath("$.opensAt").doesNotExist())
                .andExpect(jsonPath("$.registeredPlayers").isNumber())
                .andExpect(jsonPath("$.beginnerProtectionHours").value(72))
                .andExpect(jsonPath("$.inviteCode").doesNotExist());
        player.get("/api/chat/messages").andExpect(status().isOk());
    }

    @Test
    void gameRequestsAreClosedUntilTheWorldOpens() throws Exception {
        Browser player = Browser.open(mockMvc);
        player.register(Browser.uniqueUsername());

        for (String path :
                List.of(
                        "/api/ranking",
                        "/api/map?x=0&y=0&width=5&height=5",
                        "/api/villages/1",
                        "/api/reports")) {
            player.get(path)
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("WORLD_NOT_OPEN"));
        }
        player.post("/api/me/respawn", "")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("WORLD_NOT_OPEN"));

        // not logged in: still 401, not 409
        Browser.open(mockMvc).get("/api/ranking").andExpect(status().isUnauthorized());
    }

    @Test
    void guildsCanBeFoundedBeforeTheOpening() throws Exception {
        jdbc.sql("update world_settings set guilds_enabled = true").update();
        worldService.reload();
        try {
            Browser founder = Browser.open(mockMvc);
            founder.register(Browser.uniqueUsername());

            founder.post("/api/guilds", "{\"name\":\"Early Birds\",\"tag\":\"EB\"}")
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.role").value("LEADER"));
            founder.get("/api/guilds/mine")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.guild.tag").value("EB"));
            founder.get("/api/guilds").andExpect(status().isOk());
            founder.get("/api/world")
                    .andExpect(jsonPath("$.guildsEnabled").value(true))
                    .andExpect(jsonPath("$.guildMaxMembers").value(10));
        } finally {
            jdbc.sql("delete from guild").update();
            jdbc.sql("update world_settings set guilds_enabled = false").update();
            worldService.reload();
        }
    }

    @Test
    void theLoginPageCanReadThePhaseWithoutLogin() throws Exception {
        Browser visitor = Browser.open(mockMvc);
        visitor.get("/api/world/status")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phase").value("PREGAME"))
                .andExpect(jsonPath("$.name").value("Bannerfall 1"))
                .andExpect(jsonPath("$.inviteCode").doesNotExist());
        // the privacy page under the login form, too
        visitor.get("/api/world/operator").andExpect(status().isOk());

        Instant opensAt = clock.instant().plus(Duration.ofDays(3));
        setOpening(opensAt).andExpect(status().isOk());
        visitor.get("/api/world/status").andExpect(jsonPath("$.opensAt").value(opensAt.toString()));
    }

    @Test
    void theOpeningCreatesTheContentAndAVillageForEveryPlayerWhoRegisteredBefore()
            throws Exception {
        Browser first = Browser.open(mockMvc);
        String firstName = Browser.uniqueUsername();
        first.register(firstName);
        Browser second = Browser.open(mockMvc);
        String secondName = Browser.uniqueUsername();
        second.register(secondName);
        long firstPlayer = playerId(firstName);
        long villagesBefore = count("village");

        Instant opensAt = clock.instant().plus(Duration.ofDays(2));
        setOpening(opensAt)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phase").value("PREGAME"))
                .andExpect(jsonPath("$.opensAt").value(opensAt.toString()));
        processor.processDue(clock.instant());
        assertThat(worldService.phase()).isEqualTo(WorldPhase.PREGAME);

        clock.set(opensAt.plusSeconds(30));
        processor.processDue(clock.instant());

        assertThat(worldService.phase()).isEqualTo(WorldPhase.OPEN);
        assertThat(worldService.opensAt()).isNull();
        // 3 initial barbarians and 2 players
        assertThat(count("village") - villagesBefore).isGreaterThanOrEqualTo(5);
        for (Browser player : List.of(first, second)) {
            player.get("/api/me")
                    .andExpect(jsonPath("$.villages.length()").value(1))
                    .andExpect(jsonPath("$.needsRespawn").value(false));
        }
        // beginner protection counts from the opening, not from the registration
        first.get("/api/me")
                .andExpect(
                        jsonPath("$.protectedUntil")
                                .value(clock.instant().plus(Duration.ofHours(72)).toString()));
        assertThat(sent.toPlayer(firstPlayer)).anyMatch(json -> json.contains("WORLD_OPENED"));
        // the game API works now
        first.get("/api/ranking").andExpect(status().isOk());
        // the recurring growth event exists
        assertThat(
                        jsonCount(
                                "select count(*) from game_event where kind = 'BARBARIAN_GROWTH'"
                                        + " and status = 'PENDING'"))
                .isEqualTo(1);
    }

    @Test
    void theOpeningLeavesOutDeletedAndPermanentlyBannedAccounts() throws Exception {
        String keeper = Browser.uniqueUsername();
        String timedBan = Browser.uniqueUsername();
        String permanentBan = Browser.uniqueUsername();
        String deleted = Browser.uniqueUsername();
        for (String name : List.of(keeper, timedBan, permanentBan, deleted)) {
            Browser.open(mockMvc).register(name);
        }
        Instant tomorrow = clock.instant().plus(Duration.ofDays(1));
        host.post(
                        "/api/admin/players/" + playerId(timedBan) + "/ban",
                        "{\"until\":\"" + tomorrow + "\",\"reason\":\"x\"}")
                .andExpect(status().isOk());
        host.post(
                        "/api/admin/players/" + playerId(permanentBan) + "/ban",
                        "{\"until\":null,\"reason\":\"x\"}")
                .andExpect(status().isOk());
        host.post("/api/admin/players/" + playerId(deleted) + "/delete", "")
                .andExpect(status().isOk());

        host.post("/api/admin/world-opening/now", "").andExpect(status().isOk());
        processor.processDue(clock.instant());

        assertThat(worldService.phase()).isEqualTo(WorldPhase.OPEN);
        assertThat(villageCountOf(keeper)).isEqualTo(1);
        // a timed ban leaves a player in the game, so he gets his village at the opening
        assertThat(villageCountOf(timedBan)).isEqualTo(1);
        assertThat(villageCountOf(permanentBan)).isZero();
        assertThat(villageCountOf(deleted)).isZero();
    }

    @Test
    void theStatisticsBeginWithTheOpeningHoweverLongTheServerRanBefore() {
        Instant sinceBefore = statistics.since();
        try {
            jdbc.sql("update statistics_since set since = ?")
                    .param(Timestamp.from(clock.instant().minus(Duration.ofDays(3))))
                    .update();
            initializer.open();

            assertThat(statistics.since()).isEqualTo(clock.instant());
            // what a server restarted on the opening day asks for first
            assertThat(statistics.snapshot(statistics.today().minusDays(1))).isFalse();
            assertThat(statistics.snapshot(statistics.today())).isTrue();
        } finally {
            jdbc.sql("delete from player_day").update();
            jdbc.sql("delete from world_day").update();
            jdbc.sql("update statistics_since set since = ?")
                    .param(Timestamp.from(sinceBefore))
                    .update();
        }
    }

    @Test
    void aRegistrationAfterTheOpeningGetsItsVillageAsUsual() throws Exception {
        setOpening(clock.instant()).andExpect(status().isOk());
        processor.processDue(clock.instant());
        assertThat(worldService.phase()).isEqualTo(WorldPhase.OPEN);

        Browser late = Browser.open(mockMvc);
        late.register(Browser.uniqueUsername()).andExpect(jsonPath("$.villages.length()").value(1));
    }

    @Test
    void openNowOpensAtTheNextWorkerRun() throws Exception {
        Browser player = Browser.open(mockMvc);
        player.register(Browser.uniqueUsername());

        host.post("/api/admin/world-opening/now", "")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phase").value("PREGAME"));
        processor.processDue(clock.instant());

        assertThat(worldService.phase()).isEqualTo(WorldPhase.OPEN);
        player.get("/api/me").andExpect(jsonPath("$.villages.length()").value(1));
    }

    @Test
    void theTimeCanBeMovedAndTakenBack() throws Exception {
        Instant first = clock.instant().plus(Duration.ofHours(5));
        Instant later = clock.instant().plus(Duration.ofHours(9));
        setOpening(first).andExpect(status().isOk());
        setOpening(later).andExpect(status().isOk());
        assertThat(pendingOpenings()).containsExactly(later);

        clock.set(first.plusSeconds(1));
        processor.processDue(clock.instant());
        assertThat(worldService.phase()).isEqualTo(WorldPhase.PREGAME);

        host.put("/api/admin/world-opening", "{\"opensAt\":null}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.opensAt").doesNotExist());
        assertThat(pendingOpenings()).isEmpty();
        clock.set(later.plusSeconds(1));
        processor.processDue(clock.instant());
        assertThat(worldService.phase()).isEqualTo(WorldPhase.PREGAME);
    }

    @Test
    void aRestartRestoresALostOpeningEvent() throws Exception {
        Instant opensAt = clock.instant().plus(Duration.ofDays(1));
        setOpening(opensAt).andExpect(status().isOk());
        jdbc.sql("delete from game_event").update();

        initializer.initialize();

        assertThat(pendingOpenings()).containsExactly(opensAt);
        assertThat(worldService.phase()).isEqualTo(WorldPhase.PREGAME);
    }

    @Test
    void mapSizeAndTheContentCountsChangeOnlyBeforeTheOpening() throws Exception {
        String full = fullSettings(60, 7, 2);
        host.put("/api/admin/world-settings", full)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mapSize").value(60))
                .andExpect(jsonPath("$.barbarianInitialCount").value(7))
                .andExpect(jsonPath("$.npcLordCount").value(2));
        assertThat(worldService.settings().mapSize()).isEqualTo(60);

        // restore the shared values, then open
        host.put("/api/admin/world-settings", fullSettings(mapSizeBefore, 3, 0))
                .andExpect(status().isOk());
        host.post("/api/admin/world-opening/now", "").andExpect(status().isOk());
        processor.processDue(clock.instant());
        assertThat(worldService.phase()).isEqualTo(WorldPhase.OPEN);

        host.put("/api/admin/world-settings", fullSettings(60, 3, 0))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("WORLD_ALREADY_OPEN"));
        // the same value as now, and null, are fine in an open world
        host.put("/api/admin/world-settings", fullSettings(mapSizeBefore, 3, 0))
                .andExpect(status().isOk());
        host.put("/api/admin/world-settings", fullSettings(null, null, null))
                .andExpect(status().isOk());
        // the time can't be set any more
        setOpening(clock.instant().plus(Duration.ofDays(1)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("WORLD_ALREADY_OPEN"));
    }

    @Test
    void theSpreadIsStoredAsSentAndTheHostKeepsHisMapSizeAndNobleRange() throws Exception {
        int nobleBefore = worldService.settings().nobleMaxDistance();
        // the server fills nothing in: the clients send the size and range that go with a spread
        host.put(
                        "/api/admin/world-settings",
                        spreadSettings("\"VAST\"", mapSizeBefore, nobleBefore))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mapSpread").value("VAST"))
                .andExpect(jsonPath("$.mapSize").value(mapSizeBefore))
                .andExpect(jsonPath("$.nobleMaxDistance").value(nobleBefore));
        assertThat(worldService.settings().mapSpread()).isEqualTo(MapSpread.VAST);

        // the admin page filled in 130 and 91 for WIDE, the host typed the old range back
        host.put("/api/admin/world-settings", spreadSettings("\"WIDE\"", 130, nobleBefore))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mapSpread").value("WIDE"))
                .andExpect(jsonPath("$.mapSize").value(130))
                .andExpect(jsonPath("$.nobleMaxDistance").value(nobleBefore));

        // without a spread it stays (an older client)
        host.put("/api/admin/world-settings", spreadSettings(null, 130, nobleBefore))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mapSpread").value("WIDE"));

        // back to the shared values, then open: the spread is fixed from now on
        host.put(
                        "/api/admin/world-settings",
                        spreadSettings("\"NORMAL\"", mapSizeBefore, nobleBefore))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mapSpread").value("NORMAL"));
        host.post("/api/admin/world-opening/now", "").andExpect(status().isOk());
        processor.processDue(clock.instant());
        assertThat(worldService.phase()).isEqualTo(WorldPhase.OPEN);

        host.put(
                        "/api/admin/world-settings",
                        spreadSettings("\"WIDE\"", mapSizeBefore, nobleBefore))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("WORLD_ALREADY_OPEN"));
        host.put(
                        "/api/admin/world-settings",
                        spreadSettings("\"NORMAL\"", mapSizeBefore, nobleBefore))
                .andExpect(status().isOk());
        assertThat(worldService.settings().mapSpread()).isEqualTo(MapSpread.NORMAL);
    }

    @Test
    void savingTheSettingsWhileTheWorldOpensKeepsItOpen() throws Exception {
        int nobleBefore = worldService.settings().nobleMaxDistance();
        try {
            saveDuring(
                            initializer::open,
                            () ->
                                    host.put(
                                            "/api/admin/world-settings",
                                            spreadSettings(
                                                    "\"NORMAL\"", mapSizeBefore, nobleBefore + 1)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.phase").value("OPEN"))
                    .andExpect(jsonPath("$.nobleMaxDistance").value(nobleBefore + 1));

            assertTheWorldStaysOpen();
            assertThat(worldService.settings().nobleMaxDistance()).isEqualTo(nobleBefore + 1);
            // the audit log names what the host changed, not the opening it waited for
            assertThat(newestAudit("WORLD_SETTINGS"))
                    .contains("nobleMaxDistance")
                    .doesNotContain("phase");
        } finally {
            jdbc.sql("update world_settings set noble_max_distance = ?")
                    .param(nobleBefore)
                    .update();
        }
    }

    @Test
    void movingTheOpeningWhileTheWorldOpensIsRefused() throws Exception {
        saveDuring(initializer::open, () -> setOpening(clock.instant().plus(Duration.ofDays(1))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("WORLD_ALREADY_OPEN"));

        assertTheWorldStaysOpen();
        assertThat(pendingOpenings()).isEmpty();
    }

    @Test
    void settingTheEndDateWhileTheWorldOpensKeepsItOpen() throws Exception {
        Instant endsAt = clock.instant().plus(Duration.ofDays(30));
        try {
            saveDuring(
                            initializer::open,
                            () ->
                                    host.put(
                                            "/api/admin/world-end",
                                            "{\"endsAt\":\"" + endsAt + "\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.phase").value("OPEN"));

            assertTheWorldStaysOpen();
            assertThat(worldService.endsAt()).isEqualTo(endsAt);
        } finally {
            jdbc.sql("update world_settings set ends_at = null").update();
        }
    }

    @Test
    void theOpeningUsesTheSettingsOfASaveItWaitedFor() throws Exception {
        long villagesBefore = barbarianVillages();

        // the host's save holds the row, the opening waits for it
        saveDuring(
                () -> {
                    worldService.lockMapForPlacement();
                    jdbc.sql("update world_settings set barbarian_initial_count = 5").update();
                },
                () -> {
                    initializer.open();
                    return null;
                });

        assertThat(barbarianVillages() - villagesBefore).isEqualTo(5);
    }

    @Test
    void theProductionStartPutsOnlyAFreshWorldIntoThePregame() {
        jdbc.sql("update world_settings set pregame = false").update();
        worldService.reload();
        assertThat(worldService.phase()).isEqualTo(WorldPhase.OPEN);

        assertThat(worldService.enterPregame()).isTrue();
        assertThat(worldService.phase()).isEqualTo(WorldPhase.PREGAME);
        assertThat(worldService.enterPregame()).isTrue();

        // content exists: nothing to wait for
        jdbc.sql("update world_settings set pregame = false, initialized_at = now()").update();
        worldService.reload();
        assertThat(worldService.enterPregame()).isFalse();
        assertThat(worldService.phase()).isEqualTo(WorldPhase.OPEN);
    }

    @Test
    void theProductionStartKeepsAFreshWorldInThePregameEvenIfTheSettingsWereReadBefore() {
        // a fresh production database: the row says "open" (the column default) and nothing has
        // been created. A request that arrives before the start listener runs has cached that.
        jdbc.sql("update world_settings set pregame = false, initialized_at = null").update();
        worldService.reload();
        assertThat(worldService.phase()).isEqualTo(WorldPhase.OPEN);
        long villagesBefore = count("village");

        WorldInitializer startup =
                new WorldInitializer(
                        worldService,
                        barbarians,
                        npcLords,
                        scheduler,
                        opening,
                        spawns,
                        players,
                        victory,
                        events,
                        clock,
                        true,
                        true,
                        turns,
                        statistics);
        new TransactionTemplate(transactions).executeWithoutResult(status -> startup.onStart());

        assertThat(worldService.phase()).isEqualTo(WorldPhase.PREGAME);
        assertThat(count("village")).isEqualTo(villagesBefore);
        assertThat(jsonCount("select count(*) from world_settings where initialized_at is null"))
                .isEqualTo(1);
        assertThat(jsonCount("select count(*) from game_event")).isZero();
    }

    @Test
    void guildMatesStartNextToEachOtherAndCanRespawnThere() throws Exception {
        jdbc.sql("update world_settings set guilds_enabled = true").update();
        worldService.reload();
        try {
            String leaderName = Browser.uniqueUsername();
            Browser leader = Browser.open(mockMvc);
            leader.register(leaderName);
            leader.post("/api/guilds", "{\"name\":\"Start Together\",\"tag\":\"GST\"}")
                    .andExpect(status().isCreated());
            // a player in between: without the guild the mate would go to the next ring spot
            String loner = Browser.uniqueUsername();
            Browser lonerBrowser = Browser.open(mockMvc);
            lonerBrowser.register(loner);
            String mateName = Browser.uniqueUsername();
            Browser mate = Browser.open(mockMvc);
            mate.register(mateName);
            leader.post("/api/guilds/mine/invitations", "{\"playerName\":\"" + mateName + "\"}")
                    .andExpect(status().isCreated());
            long invitation =
                    JsonPath.<Number>read(
                                    mate.get("/api/guilds/mine")
                                            .andReturn()
                                            .getResponse()
                                            .getContentAsString(),
                                    "$.invitations[0].id")
                            .longValue();
            mate.post("/api/guilds/invitations/" + invitation + "/accept", "")
                    .andExpect(status().isOk());

            host.post("/api/admin/world-opening/now", "").andExpect(status().isOk());
            processor.processDue(clock.instant());
            assertThat(worldService.phase()).isEqualTo(WorldPhase.OPEN);

            // 02-game-rules §2: 4 to 6 fields from the mate, a little more if those are taken
            Coordinates leaderVillage = villageOf(leaderName);
            assertThat(villageOf(mateName).distanceTo(leaderVillage)).isLessThanOrEqualTo(8);
            assertThat(spawns.guildMateVillage(playerId(mateName))).contains(leaderVillage);
            assertThat(spawns.guildMateVillage(playerId(loner))).isEmpty();

            // the mate loses his village: the respawn screen offers the guild
            loseVillages(mateName);
            mate.get("/api/me")
                    .andExpect(jsonPath("$.needsRespawn").value(true))
                    .andExpect(jsonPath("$.respawnNearGuild").value(true));
            mate.post("/api/me/respawn", "{\"nearGuild\":true}").andExpect(status().isCreated());
            assertThat(villageOf(mateName).distanceTo(leaderVillage)).isLessThanOrEqualTo(8);

            // the leader has no village left: the longest member with one is the one to start by
            loseVillages(leaderName);
            Coordinates mateVillage = villageOf(mateName);
            assertThat(spawns.guildMateVillage(playerId(leaderName))).contains(mateVillage);
            leader.get("/api/me").andExpect(jsonPath("$.respawnNearGuild").value(true));
            leader.post("/api/me/respawn", "{\"nearGuild\":true}").andExpect(status().isCreated());
            assertThat(villageOf(leaderName).distanceTo(mateVillage)).isLessThanOrEqualTo(8);

            // without a guild there is nothing to offer
            loseVillages(loner);
            lonerBrowser
                    .get("/api/me")
                    .andExpect(jsonPath("$.needsRespawn").value(true))
                    .andExpect(jsonPath("$.respawnNearGuild").value(false));
            lonerBrowser.post("/api/me/respawn", "").andExpect(status().isCreated());

            // the host can switch it off
            jdbc.sql("update world_settings set guild_start_together = false").update();
            worldService.reload();
            assertThat(spawns.guildMateVillage(playerId(mateName))).isEmpty();
            mate.get("/api/world").andExpect(jsonPath("$.guildStartTogether").value(false));
        } finally {
            jdbc.sql("delete from guild").update();
            jdbc.sql(
                            "update world_settings set guilds_enabled = false,"
                                    + " guild_start_together = true")
                    .update();
            worldService.reload();
        }
    }

    // ---- helpers ----

    /**
     * Runs {@code change} in a transaction that commits only once {@code save} waits for its lock,
     * and answers what {@code save} came to.
     */
    private <T> T saveDuring(Runnable change, Callable<T> save) throws Exception {
        CountDownLatch changed = new CountDownLatch(1);
        CountDownLatch commit = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            try {
                Future<?> first =
                        pool.submit(() ->
                                new TransactionTemplate(transactions)
                                        .executeWithoutResult(status -> {
                                            change.run();
                                            changed.countDown();
                                            await(commit);
                                        }));
                await(changed);
                Future<T> second = pool.submit(save);
                awaitALockWait();
                commit.countDown();
                first.get(20, TimeUnit.SECONDS);
                return second.get(20, TimeUnit.SECONDS);
            } finally {
                commit.countDown();
            }
        }
    }

    private static void await(CountDownLatch latch) {
        try {
            assertThat(latch.await(20, TimeUnit.SECONDS)).isTrue();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AssertionError(e);
        }
    }

    /** Waits until another connection waits for a row lock. */
    private void awaitALockWait() throws InterruptedException {
        long until = System.nanoTime() + Duration.ofSeconds(20).toNanos();
        while (jsonCount(
                        "select count(*) from pg_stat_activity where wait_event_type = 'Lock'"
                                + " and datname = current_database()")
                == 0) {
            assertThat(System.nanoTime()).as("the save waits for the row").isLessThan(until);
            Thread.sleep(20);
        }
    }

    private void assertTheWorldStaysOpen() {
        assertThat(jsonCount("select count(*) from world_settings where initialized_at is null"))
                .isZero();
        assertThat(worldService.phase()).isEqualTo(WorldPhase.OPEN);
    }

    private String newestAudit(String action) {
        return jdbc.sql(
                        "select details::text from admin_action where action = ?"
                                + " order by id desc limit 1")
                .param(action)
                .query(String.class)
                .single();
    }

    private long barbarianVillages() {
        return jsonCount("select count(*) from village where player_id is null");
    }

    /** The player's (only) village. */
    private Coordinates villageOf(String username) {
        return jdbc.sql(
                        "select v.x, v.y from village v join player p on p.id = v.player_id"
                                + " join account a on a.id = p.account_id where a.username = ?")
                .param(username)
                .query((rs, row) -> new Coordinates(rs.getInt("x"), rs.getInt("y")))
                .single();
    }

    /** The player's villages turn barbarian, as if conquered by nobody. */
    private void loseVillages(String username) {
        long player = playerId(username);
        jdbc.sql("update village set player_id = null where player_id = ?").param(player).update();
        jdbc.sql("update player set village_count = 0, points = 0 where id = ?")
                .param(player)
                .update();
    }

    private ResultActions setOpening(Instant opensAt) throws Exception {
        return host.put("/api/admin/world-opening", "{\"opensAt\":\"" + opensAt + "\"}");
    }

    private List<Instant> pendingOpenings() {
        return jdbc
                .sql(
                        "select due_at from game_event where kind = 'WORLD_OPEN'"
                                + " and status = 'PENDING'")
                .query(Timestamp.class)
                .list()
                .stream()
                .map(Timestamp::toInstant)
                .toList();
    }

    private long playerId(String username) {
        return jdbc.sql(
                        "select p.id from player p join account a on a.id = p.account_id"
                                + " where a.username = ?")
                .param(username)
                .query(Long.class)
                .single();
    }

    private long villageCountOf(String username) {
        return jdbc.sql(
                        "select p.village_count from player p join account a on a.id = p.account_id"
                                + " where a.username = ?")
                .param(username)
                .query(Long.class)
                .single();
    }

    private long count(String table) {
        return jdbc.sql("select count(*) from " + table).query(Long.class).single();
    }

    private long jsonCount(String sql) {
        return jdbc.sql(sql).query(Long.class).single();
    }

    private static String fullSettings(Integer mapSize, Integer barbarians, Integer lords) {
        return """
        {"name":"Bannerfall 1","speed":1.0,"unitSpeed":1.0,"startResources":500,
         "luckRange":0.25,"beginnerProtectionHours":72,"nobleMaxDistance":70,
         "loyaltyRegenPerHour":1.0,"buildQueueSize":5,"buildQueueMax":10,"recruitQueueSize":5,
         "cancelWindowSeconds":600,"barbariansPerNewPlayer":0,"barbarianGrowthEnabled":true,
         "tradeMaxRatio":3.0,"inviteCode":"change-me","npcThinkMinutes":20,
         "mapSize":%s,"barbarianInitialCount":%s,"npcLordCount":%s}
        """
                .formatted(mapSize, barbarians, lords);
    }

    /**
     * The whole form with a spread ({@code null} or a JSON string), a map size and a noble range.
     */
    private static String spreadSettings(String spread, int mapSize, int nobleMaxDistance) {
        return """
        {"name":"Bannerfall 1","speed":1.0,"unitSpeed":1.0,"startResources":500,
         "luckRange":0.25,"beginnerProtectionHours":72,"nobleMaxDistance":%d,
         "loyaltyRegenPerHour":1.0,"buildQueueSize":5,"buildQueueMax":10,"recruitQueueSize":5,
         "cancelWindowSeconds":600,"barbariansPerNewPlayer":0,"barbarianGrowthEnabled":true,
         "tradeMaxRatio":3.0,"inviteCode":"change-me","npcThinkMinutes":20,
         "mapSize":%d,"mapSpread":%s}
        """
                .formatted(nobleMaxDistance, mapSize, spread);
    }
}
