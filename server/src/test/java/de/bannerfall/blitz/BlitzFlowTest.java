package de.bannerfall.blitz;

import static de.bannerfall.TestPlayer.body;
import static de.bannerfall.TestPlayer.number;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import de.bannerfall.Browser;
import de.bannerfall.Host;
import de.bannerfall.IntegrationTest;
import de.bannerfall.MutableClock;
import de.bannerfall.SentMessages;
import de.bannerfall.TestEventHandler;
import de.bannerfall.TestPlayer;
import de.bannerfall.common.Coordinates;
import de.bannerfall.event.EventProcessor;
import de.bannerfall.event.EventScheduler;
import de.bannerfall.event.GameEventKind;
import de.bannerfall.gamedata.BuildingType;
import de.bannerfall.world.WorldPhase;
import de.bannerfall.world.WorldService;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/**
 * A Blitz (02-game-rules §33): it stands still at night and picks up exactly where it stopped, its
 * end stays where the host put it, and it starts with towns. Every test begins at 18:00 (German
 * time) of a new day.
 */
@IntegrationTest
class BlitzFlowTest {

    private static final ZoneId BERLIN = ZoneId.of("Europe/Berlin");
    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Autowired MockMvc mockMvc;
    @Autowired MutableClock clock;
    @Autowired JdbcClient jdbc;
    @Autowired WorldService worldService;
    @Autowired EventProcessor processor;
    @Autowired EventScheduler scheduler;
    @Autowired PlatformTransactionManager transactions;
    @Autowired TestEventHandler testEvents;
    @Autowired SentMessages sent;

    private Host host;
    private TestPlayer alice;
    private Instant evening;
    private Instant night;
    private Instant morning;

    @BeforeEach
    void startAnEvening() throws Exception {
        host = new Host(mockMvc);
        testEvents.reset();
        jdbc.sql("delete from game_event").update();
        LocalDate day = clock.instant().atZone(BERLIN).toLocalDate().plusDays(1);
        evening = at(day, 18);
        night = at(day, 23);
        morning = at(day.plusDays(1), 8);
        clock.set(evening);
        alice = TestPlayer.register(mockMvc);
        jdbc.sql(
                        "update world_settings set mode = 'BLITZ', rest_start_hour = 23,"
                                + " rest_end_hour = 8, nights_from = ?")
                .param(Timestamp.from(evening))
                .update();
        worldService.reload();
    }

    @AfterEach
    void putTheWorldBack() {
        testEvents.reset();
        jdbc.sql("delete from movement where source_village_id = ?")
                .param(alice.villageId)
                .update();
        jdbc.sql("delete from game_event").update();
        jdbc.sql("delete from world_result_side").update();
        jdbc.sql("delete from world_result").update();
        jdbc.sql(
                        """
                        update world_settings set mode = 'STANDARD', rest_start_hour = 23,
                            rest_end_hour = 8, start_level = 'VILLAGE', nights_from = null,
                            asleep_since = null, ends_at = null, ended_at = null,
                            victory_leader = null, victory_leader_since = null
                        """)
                .update();
        worldService.reload();
    }

    // ---- the nights ----

    @Test
    void theWorldStandsStillAtNightAndEverythingKeepsTheTimeItHadLeft() throws Exception {
        clock.set(night.minus(Duration.ofMinutes(1)));
        long order = alice.enqueueOk(BuildingType.WOODCUTTER);
        Instant buildEnd = night.plus(Duration.ofMinutes(3));
        setBuildEnd(order, buildEnd);
        schedule(7101L, night.minusSeconds(10));
        schedule(7102L, night.plusSeconds(10));
        emptyWarehouse();
        Instant endsAt = morning.plus(Duration.ofHours(14));
        end(endsAt).andExpect(status().isOk());

        // the tick is late: the hour itself counts
        clock.set(night.plusSeconds(40));
        processor.processRound(clock.instant());
        assertThat(worldService.asleepSince()).isEqualTo(night);
        assertThat(testEvents.handledRefs()).containsExactly(7101L);
        assertThat(sent.toPlayer(alice.playerId)).anyMatch(m -> m.contains("WORLD_TIME_MOVED"));

        clock.set(morning.minusSeconds(1));
        processor.processRound(clock.instant());
        assertThat(worldService.asleepSince()).isEqualTo(night);
        assertThat(testEvents.handledRefs()).containsExactly(7101L);
        String asleep = body(alice.village().andExpect(status().isOk()));

        clock.set(morning.plusSeconds(2));
        processor.processRound(clock.instant());
        assertThat(worldService.asleepSince()).isNull();
        Duration length = Duration.between(night, morning);
        assertThat(timestamp("select end_at from build_order where id = " + order))
                .isEqualTo(buildEnd.plus(length));
        assertThat(testEvents.handledRefs()).containsExactly(7101L);
        clock.set(morning.plusSeconds(10));
        processor.processRound(clock.instant());
        assertThat(testEvents.handledRefs()).containsExactly(7101L, 7102L);

        // a minute before the night and ten seconds after it, nothing in between
        double perHour = JsonPath.<Number>read(asleep, "$.production.wood").doubleValue();
        assertThat(wood(asleep)).isCloseTo(perHour / 60, within(0.01));
        assertThat(wood(body(alice.village()))).isCloseTo(perHour * 70 / 3600, within(0.01));

        // the end does not move
        assertThat(worldService.endsAt()).isEqualTo(endsAt);
        assertThat(pending(GameEventKind.WORLD_END)).containsExactly(endsAt);
        assertThat(pending(GameEventKind.WORLD_LAST_HOUR))
                .containsExactly(endsAt.minus(Duration.ofHours(1)));
    }

    @Test
    void aMarchOverTheNightArrivesByAsMuchLater() throws Exception {
        TestPlayer bob = TestPlayer.register(mockMvc);
        jdbc.sql("update player set protected_until = ? where id = ?")
                .params(Timestamp.from(evening), bob.playerId)
                .update();
        jdbc.sql(
                        "update unit_stack set u_axeman = 10 where home_village_id = ? and"
                                + " location_village_id = ?")
                .params(alice.villageId, alice.villageId)
                .update();
        clock.set(night.minusSeconds(5));
        String command =
                body(
                        alice.command("ATTACK", coordinates(bob), "{\"AXEMAN\":10}")
                                .andExpect(status().isCreated()));
        long movement = number(command, "$.id").longValue();
        Instant arrive = Instant.parse(JsonPath.read(command, "$.arriveAt"));
        assertThat(arrive).isAfter(night);

        clock.set(morning);
        processor.processRound(clock.instant());
        assertThat(timestamp("select arrive_at from movement where id = " + movement))
                .isEqualTo(arrive.plus(Duration.between(night, morning)));
        assertThat(pending(GameEventKind.MOVEMENT_ARRIVE))
                .containsExactly(arrive.plus(Duration.between(night, morning)));
    }

    @Test
    void aServerThatWasOffAllNightCatchesUp() throws Exception {
        schedule(7201L, night.minus(Duration.ofMinutes(30)));
        schedule(7202L, night.plus(Duration.ofMinutes(30)));
        clock.set(night.minus(Duration.ofHours(1)));
        processor.processRound(clock.instant());
        assertThat(testEvents.handledRefs()).isEmpty();

        // back at ten: the event before the night runs, the one after it still has its half hour
        clock.set(morning.plus(Duration.ofMinutes(20)));
        processor.processRound(clock.instant());
        assertThat(worldService.asleepSince()).isNull();
        assertThat(testEvents.handledRefs()).containsExactly(7201L);
        clock.set(morning.plus(Duration.ofMinutes(30)));
        processor.processRound(clock.instant());
        assertThat(testEvents.handledRefs()).containsExactly(7201L, 7202L);
    }

    @Test
    void aServerThatWasOffForTwoNightsSleepsThroughBoth() {
        Instant secondMorning = morning.atZone(BERLIN).plusDays(1).toInstant();
        schedule(7301L, night.plus(Duration.ofHours(1)));
        schedule(7302L, night.plus(Duration.ofHours(15)).plusSeconds(60));

        clock.set(secondMorning.plusSeconds(30));
        processor.processRound(clock.instant());
        assertThat(worldService.asleepSince()).isNull();
        assertThat(testEvents.handledRefs()).containsExactly(7301L);
        assertThat(pending(GameEventKind.TEST)).containsExactly(secondMorning.plusSeconds(60));
    }

    @Test
    void whatActsByTheClockWaitsForTheMorningWhenAStoppedServerCatchesUp() {
        // handled at ten in the morning, its next look must not be moved on by the night again
        schedule(GameEventKind.STORAGE_CHECK, null, night.minus(Duration.ofMinutes(30)));
        clock.set(morning.plus(Duration.ofHours(2)));
        processor.processRound(clock.instant());
        assertThat(pending(GameEventKind.STORAGE_CHECK))
                .containsExactly(clock.instant().plus(Duration.ofMinutes(2)));

        // the same over the next two nights, with the day between them
        Instant thirdMorning = morning.atZone(BERLIN).plusDays(2).toInstant();
        clock.set(thirdMorning.plus(Duration.ofHours(2)));
        processor.processRound(clock.instant());
        assertThat(worldService.asleepSince()).isNull();
        assertThat(pending(GameEventKind.STORAGE_CHECK))
                .containsExactly(clock.instant().plus(Duration.ofMinutes(2)));
    }

    @Test
    void whoJoinedOnTheFirstEveningIsNoPioneerAfterTheNight() throws Exception {
        jdbc.sql("update world_settings set initialized_at = ?")
                .param(Timestamp.from(evening.minus(Duration.ofHours(1))))
                .update();
        worldService.reload();
        try {
            clock.set(morning);
            processor.processRound(night);
            processor.processRound(morning);
            alice.browser.get("/api/achievements").andExpect(status().isOk());
            assertThat(
                            jdbc.sql(
                                            "select achievement from player_achievement where"
                                                    + " player_id = ?")
                                    .param(alice.playerId)
                                    .query(String.class)
                                    .list())
                    .doesNotContain("PIONEER");
        } finally {
            jdbc.sql("update world_settings set initialized_at = null").update();
            worldService.reload();
        }
    }

    @Test
    void readingAndTheChatStayOpenAtNightOrdersDoNot() throws Exception {
        clock.set(night);
        // the worker has not ticked yet, the night has begun all the same
        assertRefused(alice.enqueue(BuildingType.WOODCUTTER));
        processor.processRound(night);

        clock.set(night.plus(Duration.ofHours(2)));
        assertRefused(alice.enqueue(BuildingType.WOODCUTTER));
        alice.village().andExpect(status().isOk());
        alice.browser
                .get("/api/world")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mode").value("BLITZ"))
                .andExpect(jsonPath("$.pausedAt").doesNotExist())
                .andExpect(jsonPath("$.rest.startHour").value(23))
                .andExpect(jsonPath("$.rest.endHour").value(8))
                .andExpect(jsonPath("$.rest.zone").value("Europe/Berlin"))
                .andExpect(jsonPath("$.rest.since").value(night.toString()))
                .andExpect(jsonPath("$.rest.until").value(morning.toString()));
        alice.browser
                .put("/api/chat/seen", "{\"guildId\":null,\"id\":1}")
                .andExpect(status().is2xxSuccessful());

        clock.set(morning);
        processor.processRound(morning);
        alice.enqueue(BuildingType.WOODCUTTER).andExpect(status().isCreated());
        alice.browser
                .get("/api/world")
                .andExpect(jsonPath("$.rest.since").doesNotExist())
                .andExpect(jsonPath("$.rest.until").doesNotExist());
    }

    @Test
    void whoJoinsAtNightHasTheWholeProtectionInTheMorning() throws Exception {
        processor.processRound(evening);
        clock.set(night);
        processor.processRound(night);
        clock.set(night.plus(Duration.ofHours(3)));
        TestPlayer late = TestPlayer.register(mockMvc);

        clock.set(morning);
        processor.processRound(morning);
        assertThat(timestamp("select protected_until from player where id = " + late.playerId))
                .isEqualTo(
                        morning.plus(
                                Duration.ofHours(
                                        worldService.settings().beginnerProtectionHours())));
    }

    // ---- the hours changed in a running world ----

    @Test
    void theHostMakesTheNightLongerOrShorterWhileTheWorldRests() throws Exception {
        clock.set(night);
        processor.processRound(night);

        clock.set(night.plus(Duration.ofHours(1)));
        settings(Map.of("restEndHour", 10)).andExpect(status().isOk());
        clock.set(morning);
        processor.processRound(morning);
        assertThat(worldService.asleepSince()).isEqualTo(night);

        // shorter than what is over already: it wakes now, and does not fall asleep again
        clock.set(morning.plus(Duration.ofMinutes(5)));
        settings(Map.of("restEndHour", 7)).andExpect(status().isOk());
        processor.processRound(clock.instant());
        assertThat(worldService.asleepSince()).isNull();
        processor.processRound(clock.instant());
        assertThat(worldService.asleepSince()).isNull();
        assertThat(worldService.nextRestChange())
                .isEqualTo(night.atZone(BERLIN).plusDays(1).toInstant());
    }

    @Test
    void hoursThatHaveBegunAlreadyCountFromTheChange() throws Exception {
        clock.set(evening.plus(Duration.ofHours(2)));
        settings(Map.of("restStartHour", 19)).andExpect(status().isOk());
        processor.processRound(clock.instant());
        // the hour from seven to eight was played
        assertThat(worldService.asleepSince()).isEqualTo(evening.plus(Duration.ofHours(2)));
    }

    @Test
    void equalHoursSwitchTheNightsOff() throws Exception {
        settings(Map.of("restStartHour", 8, "restEndHour", 8)).andExpect(status().isOk());
        clock.set(night.plus(Duration.ofHours(1)));
        processor.processRound(clock.instant());
        assertThat(worldService.asleepSince()).isNull();
        alice.enqueue(BuildingType.WOODCUTTER).andExpect(status().isCreated());
    }

    @Test
    void theModeAndTheStartLevelStayOnceTheWorldIsOpen() throws Exception {
        settings(Map.of("mode", "STANDARD"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("WORLD_ALREADY_OPEN"));
        settings(Map.of("startLevel", "TOWN"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("WORLD_ALREADY_OPEN"));
        settings(Map.of("soloMode", true))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION"));
    }

    // ---- the end ----

    @Test
    void theEndCanNotLieInsideANight() throws Exception {
        assertInTheNight(end(night.plusSeconds(1)));
        assertInTheNight(end(morning.minusSeconds(1)));
        end(night).andExpect(status().isOk());
        end(morning).andExpect(status().isOk());
        end(morning.plus(Duration.ofHours(1))).andExpect(status().isOk());
        // nor can the night be put around the end
        assertInTheNight(settings(Map.of("restEndHour", 10)));
        settings(Map.of("restEndHour", 9)).andExpect(status().isOk());
    }

    @Test
    void theWorldEndsOnTimeWithANoticeAnHourBefore() throws Exception {
        Instant endsAt = morning.plus(Duration.ofHours(14));
        end(endsAt).andExpect(status().isOk());
        for (Instant at : List.of(night, morning, endsAt.minus(Duration.ofHours(1)))) {
            assertThat(sent.toPlayer(alice.playerId)).noneMatch(m -> m.contains("WORLD_LAST_HOUR"));
            clock.set(at);
            processor.processRound(at);
        }
        assertThat(sent.toPlayer(alice.playerId))
                .filteredOn(m -> m.contains("WORLD_LAST_HOUR"))
                .singleElement()
                .asString()
                .contains(endsAt.toString());
        assertThat(worldService.phase()).isEqualTo(WorldPhase.OPEN);

        clock.set(endsAt.plusSeconds(3));
        processor.processRound(clock.instant());
        assertThat(worldService.phase()).isEqualTo(WorldPhase.ENDED);
        assertThat(timestamp("select ended_at from world_settings")).isEqualTo(endsAt);
    }

    @Test
    void anEndMovedKeepsOneNotice() throws Exception {
        end(morning.plus(Duration.ofHours(14))).andExpect(status().isOk());
        end(morning.plus(Duration.ofHours(12))).andExpect(status().isOk());
        assertThat(pending(GameEventKind.WORLD_LAST_HOUR))
                .containsExactly(morning.plus(Duration.ofHours(11)));
        // nearer than an hour: the end itself is notice enough
        end(evening.plus(Duration.ofMinutes(30))).andExpect(status().isOk());
        assertThat(pending(GameEventKind.WORLD_LAST_HOUR)).isEmpty();
        end(null).andExpect(status().isOk());
        assertThat(pending(GameEventKind.WORLD_END)).isEmpty();
    }

    @Test
    void anEndAtTheHourOfTheNightEndsBeforeTheWorldRests() throws Exception {
        end(night).andExpect(status().isOk());
        clock.set(night.plusSeconds(5));
        processor.processRound(clock.instant());
        assertThat(worldService.phase()).isEqualTo(WorldPhase.ENDED);
        assertThat(timestamp("select ended_at from world_settings")).isEqualTo(night);
        assertThat(worldService.asleepSince()).isNull();
    }

    @Test
    void endedByTheHostAtNightItCanBeReopenedWithoutASecondNight() throws Exception {
        schedule(7401L, night.plus(Duration.ofMinutes(10)));
        clock.set(night);
        processor.processRound(night);
        clock.set(night.plus(Duration.ofHours(4)));
        host.post("/api/admin/world-end/now", "").andExpect(status().isOk());
        processor.processRound(clock.instant());
        assertThat(worldService.phase()).isEqualTo(WorldPhase.ENDED);

        clock.set(morning.plus(Duration.ofHours(3)));
        host.post("/api/admin/world-end/reopen", "").andExpect(status().isOk());
        assertThat(worldService.phase()).isEqualTo(WorldPhase.OPEN);
        processor.processRound(clock.instant());
        assertThat(worldService.asleepSince()).isNull();
        // the ten minutes it had left when the world fell asleep
        assertThat(pending(GameEventKind.TEST))
                .containsExactly(clock.instant().plus(Duration.ofMinutes(10)));
    }

    @Test
    void endedInTheMomentBeforeTheWorldFallsAsleepItEndsAtOnce() throws Exception {
        clock.set(night.plusMillis(100));
        host.post("/api/admin/world-end/now", "").andExpect(status().isOk());
        processor.processRound(clock.instant());
        assertThat(worldService.phase()).isEqualTo(WorldPhase.ENDED);
        assertThat(timestamp("select ended_at from world_settings")).isEqualTo(night);
    }

    // ---- the start ----

    @Test
    void aTownHasItsBuildingsAndResourcesAndNobodyEarnedThem() throws Exception {
        jdbc.sql("update world_settings set start_level = 'TOWN'").update();
        worldService.reload();
        TestPlayer town = TestPlayer.register(mockMvc);
        String village = body(town.village().andExpect(status().isOk()));
        assertThat(number(village, "$.resources.wood").intValue()).isEqualTo(20_000);
        assertThat(
                        jdbc.sql("select b_headquarters from village where id = ?")
                                .param(town.villageId)
                                .query(Integer.class)
                                .single())
                .isEqualTo(16);
        int used = number(village, "$.population.used").intValue();
        assertThat(used).isLessThan(number(village, "$.population.capacity").intValue());

        // the first level built by himself is no Foreman's, and the points are no Growth
        town.enqueueOk(BuildingType.WOODCUTTER);
        clock.advance(Duration.ofHours(3));
        processor.processRound(clock.instant());
        assertThat(
                        jdbc.sql(
                                        "select achievement from player_achievement where player_id"
                                                + " = ?")
                                .param(town.playerId)
                                .query(String.class)
                                .list())
                .doesNotContain("FOREMAN", "GROWTH");
    }

    @Test
    void thePublicStatusNamesTheMode() throws Exception {
        Browser.open(mockMvc)
                .get("/api/world/status")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mode").value("BLITZ"));
    }

    // ---- helpers ----

    private static void assertRefused(ResultActions result) throws Exception {
        result.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("WORLD_RESTS"));
    }

    private static void assertInTheNight(ResultActions result) throws Exception {
        result.andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("END_IN_THE_NIGHT"));
    }

    private ResultActions end(Instant endsAt) throws Exception {
        return host.put(
                "/api/admin/world-end",
                "{\"endsAt\":%s}".formatted(endsAt == null ? "null" : "\"" + endsAt + "\""));
    }

    /** The host's settings as they are, with {@code changes}. */
    private ResultActions settings(Map<String, Object> changes) throws Exception {
        String now = body(host.get("/api/admin/world-settings").andExpect(status().isOk()));
        Map<String, Object> all = new LinkedHashMap<>(JsonPath.<Map<String, Object>>read(now, "$"));
        all.putAll(changes);
        return host.put("/api/admin/world-settings", JSON.writeValueAsString(all));
    }

    private void schedule(long ref, Instant at) {
        schedule(GameEventKind.TEST, ref, at);
    }

    private void schedule(GameEventKind kind, Long ref, Instant at) {
        new TransactionTemplate(transactions)
                .executeWithoutResult(status -> scheduler.schedule(kind, ref, at));
    }

    private void setBuildEnd(long order, Instant at) {
        jdbc.sql("update build_order set end_at = ? where id = ?")
                .params(Timestamp.from(at), order)
                .update();
        jdbc.sql("update game_event set due_at = ? where kind = 'BUILD_COMPLETE' and ref_id = ?")
                .params(Timestamp.from(at), order)
                .update();
    }

    private void emptyWarehouse() {
        jdbc.sql(
                        "update village set wood = 0, clay = 0, iron = 0, resources_updated_at = ?"
                                + " where id = ?")
                .params(Timestamp.from(clock.instant()), alice.villageId)
                .update();
    }

    private static double wood(String village) {
        return JsonPath.<Number>read(village, "$.resources.wood").doubleValue();
    }

    private List<Instant> pending(GameEventKind kind) {
        return jdbc
                .sql("select due_at from game_event where kind = ? and status = 'PENDING'")
                .param(kind.name())
                .query(Timestamp.class)
                .list()
                .stream()
                .map(Timestamp::toInstant)
                .toList();
    }

    private Instant timestamp(String sql) {
        return jdbc.sql(sql).query(Timestamp.class).single().toInstant();
    }

    private static Instant at(LocalDate day, int hour) {
        return day.atTime(hour, 0).atZone(BERLIN).toInstant();
    }

    private static Coordinates coordinates(TestPlayer player) throws Exception {
        String village = body(player.village());
        return new Coordinates(
                number(village, "$.x").intValue(), number(village, "$.y").intValue());
    }
}
