package de.bannerfall.turn;

import static de.bannerfall.TestPlayer.body;
import static de.bannerfall.TestPlayer.number;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import de.bannerfall.IntegrationTest;
import de.bannerfall.MutableClock;
import de.bannerfall.SentMessages;
import de.bannerfall.TestFields;
import de.bannerfall.TestPlayer;
import de.bannerfall.barbarian.BarbarianService;
import de.bannerfall.common.Coordinates;
import de.bannerfall.gamedata.UnitType;
import de.bannerfall.world.WorldService;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;

/**
 * What others learn of an order while everybody plans, which is nothing (02-game-rules §35.3), how
 * it is taken back, and that an attack is seen for a turn before it lands (§35.5).
 */
@IntegrationTest
@ExtendWith(TurnWorld.class)
class TurnHidingTest {

    private static final Duration DAY = Duration.ofHours(24);

    /** Every endpoint of the API, as the snapshot test keeps it. */
    private static final Path API = Path.of("../web/src/api/openapi.json");

    /** Answers that change by themselves. */
    private static final Set<String> RESTLESS = Set.of("/api/ping", "/api/auth/csrf");

    @Autowired MockMvc mockMvc;
    @Autowired MutableClock wall;
    @Autowired JdbcClient jdbc;
    @Autowired BarbarianService barbarians;
    @Autowired SentMessages sent;
    @Autowired WorldService worldService;
    @Autowired TurnStore turns;
    @Autowired TurnLock lock;
    @Autowired TurnEngine engine;

    private TestPlayer sender;
    private TestPlayer target;
    private Coordinates targetAt;
    private Instant opened;
    private Long guild;

    @BeforeEach
    void setUp() throws Exception {
        opened = turns.current().gameNow();
        sender = TestPlayer.register(mockMvc);
        target = TestPlayer.register(mockMvc);
        TurnWorld.moveNextTo(jdbc, target, sender);
        targetAt = TurnWorld.coordinates(target);
        TurnWorld.setHomeUnits(jdbc, sender, "u_axeman", 100);
        TurnWorld.setHomeUnits(jdbc, sender, "u_spearman", 100);
        for (TestPlayer player : List.of(sender, target)) {
            TurnWorld.unprotect(jdbc, player, opened, Duration.ofSeconds(1));
            TurnWorld.stock(jdbc, player, opened);
        }
    }

    @AfterEach
    void dropTheGuild() {
        if (guild != null) {
            jdbc.sql("delete from guild where id = ?").param(guild).update();
        }
    }

    // ---- hiding ----

    /**
     * The game's time stands still, so without an order every answer stays as it was, to the
     * letter. New endpoints are asked by themselves.
     */
    @Test
    void noAnswerChangesForAnybodyElseUntilTheTurnRuns() throws Exception {
        TestPlayer mate = TestPlayer.register(mockMvc);
        TestPlayer senderMate = TestPlayer.register(mockMvc);
        TestPlayer stranger = TestPlayer.register(mockMvc);
        guild("Hidden", target, mate);
        protectTheSender(); // the attack will end it, which nobody may see either
        List<TestPlayer> others = List.of(target, mate, senderMate, stranger);
        List<Map<String, String>> before = new ArrayList<>();
        for (TestPlayer player : others) {
            answers(player); // what is made on the first look
            before.add(answers(player));
        }
        assertThat(before.getFirst().keySet())
                .contains(
                        "/api/now",
                        "/api/map/movements",
                        "/api/map/movement-lines",
                        "/api/banners",
                        "/api/me",
                        "/api/villages/{villageId}/troops",
                        "/api/villages/{villageId}/market")
                .hasSizeGreaterThan(40);
        List<Integer> messages = others.stream().map(this::messages).toList();

        send("ATTACK", "{\"AXEMAN\":10}");
        sender.train(targetAt, "{\"AXEMAN\":5}", "{\"AXEMAN\":5}")
                .andExpect(status().is2xxSuccessful());
        long support = send("SUPPORT", "{\"SPEARMAN\":10}");
        transport();

        for (int i = 0; i < others.size(); i++) {
            Map<String, String> after = answers(others.get(i));
            for (String path : after.keySet()) {
                assertThat(after.get(path))
                        .as("%s, asked by %s", path, i)
                        .isEqualTo(before.get(i).get(path));
            }
        }
        assertThat(others.stream().map(this::messages)).isEqualTo(messages);

        // the sender himself sees everything
        sender.troops().andExpect(jsonPath("$.outgoing.length()").value(4));
        sender.browser
                .get(sender.villagePath() + "/market")
                .andExpect(jsonPath("$.outgoing.length()").value(1));
        assertThat(support).isPositive();
    }

    @Test
    void theHiddenAttackDoesNotGiveItselfAwayByARefusal() throws Exception {
        TurnWorld.setHomeUnits(jdbc, target, "u_spearman", 50);
        send("ATTACK", "{\"AXEMAN\":10}");
        // with an attack on its way nobody takes a dismissal back; he learns nothing of it yet
        target.cancelDismiss(target.dismissOk(UnitType.SPEARMAN, 10))
                .andExpect(status().is2xxSuccessful());

        turn();
        target.cancelDismiss(target.dismissOk(UnitType.SPEARMAN, 10))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DISMISS_LOCKED"));
    }

    @Test
    void afterTheTurnTheTargetSeesTheAttackWithATurnToAnswer() throws Exception {
        long attack = send("ATTACK", "{\"AXEMAN\":10}");
        turn();

        target.troops()
                .andExpect(jsonPath("$.incoming.length()").value(1))
                .andExpect(jsonPath("$.incoming[0].kind").value("ATTACK"));
        target.browser.get("/api/map/movements").andExpect(jsonPath("$[0].attacks").value(1));
        target.browser
                .get("/api/turn/summary")
                .andExpect(jsonPath("$.coming[0].village.id").value(target.villageId))
                .andExpect(jsonPath("$.coming[0].attacks").value(1))
                .andExpect(jsonPath("$.reports").isEmpty());

        // too late to take it back
        sender.cancelMovement(attack)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CANCEL_WINDOW_OVER"));
        sender.troops()
                .andExpect(jsonPath("$.outgoing[0].cancellableUntil").value(nullValue()))
                .andExpect(jsonPath("$.outgoing[0].dayAdded").value(true));

        turn();
        assertThat(target.reportKinds()).contains("DEFENSE");
        target.browser
                .get("/api/turn/summary")
                .andExpect(jsonPath("$.reports.length()").value(1))
                .andExpect(jsonPath("$.coming").isEmpty());
    }

    @Test
    void aSupportAndMerchantsNeedNoWarning() throws Exception {
        send("SUPPORT", "{\"SPEARMAN\":10}");
        transport();
        turn();
        target.troops()
                .andExpect(jsonPath("$.incoming").isEmpty())
                .andExpect(jsonPath("$.supportsHere[0].units.SPEARMAN").value(10));
        assertThat(target.reportKinds()).contains("TRADE_ARRIVED", "SUPPORT_ARRIVED");
    }

    @Test
    void aTradeBothAgreedOnIsNoSecret() throws Exception {
        String offer =
                body(
                        sender.browser
                                .post(
                                        sender.villagePath() + "/offers",
                                        """
                                        {"offerResource":"WOOD","offerAmount":1000,
                                        "wantResource":"IRON","wantAmount":1000,"count":1}\
                                        """)
                                .andExpect(status().isCreated()));
        target.browser
                .post(
                        "/api/offers/" + number(offer, "$.id") + "/accept",
                        "{\"villageId\":" + target.villageId + ",\"count\":1}")
                .andExpect(status().isCreated());
        for (TestPlayer player : List.of(sender, target)) {
            player.browser
                    .get(player.villagePath() + "/market")
                    .andExpect(jsonPath("$.incoming.length()").value(1))
                    .andExpect(jsonPath("$.outgoing.length()").value(1));
        }
    }

    @Test
    void anAttackEndsTheProtectionOnlyWhenTheTurnStarts() throws Exception {
        Instant until = protectTheSender();
        Coordinates senderAt = TurnWorld.coordinates(sender);
        TurnWorld.setHomeUnits(jdbc, target, "u_axeman", 20);
        send("ATTACK", "{\"AXEMAN\":10}");
        assertThat(protection()).isEqualTo(until);
        target.command("ATTACK", senderAt, "{\"AXEMAN\":10}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PROTECTED_TARGET"));

        turn();
        assertThat(protection()).isEqualTo(opened);
        target.command("ATTACK", senderAt, "{\"AXEMAN\":10}").andExpect(status().isCreated());
    }

    @Test
    void anAttackTakenBackLeavesTheProtection() throws Exception {
        Instant until = protectTheSender();
        long attack = send("ATTACK", "{\"AXEMAN\":10}");
        send("SUPPORT", "{\"SPEARMAN\":10}");
        sender.cancelMovement(attack).andExpect(status().isOk());
        turn();
        assertThat(protection()).isEqualTo(until);
    }

    // ---- taking back ----

    @Test
    void anOrderIsTakenBackAtOnceAndWhole() throws Exception {
        String before = body(sender.troops());
        long attack = send("ATTACK", "{\"AXEMAN\":60}");
        long support = send("SUPPORT", "{\"SPEARMAN\":30}");
        int events = events();
        wall.advance(Duration.ofHours(5)); // no window of minutes

        sender.cancelMovement(attack).andExpect(status().isOk());
        sender.cancelMovement(support).andExpect(status().isOk());

        assertThat(body(sender.troops())).isEqualTo(before);
        assertThat(events()).isEqualTo(events - 2);
        sender.cancelMovement(attack).andExpect(status().isNotFound());
        send("ATTACK", "{\"AXEMAN\":100}"); // all of them again
        turn();
        target.troops().andExpect(jsonPath("$.incoming.length()").value(1));
    }

    @Test
    void oneAttackOfATrainIsTakenBackAlone() throws Exception {
        String train =
                body(
                        sender.train(targetAt, "{\"AXEMAN\":5}", "{\"AXEMAN\":7}")
                                .andExpect(status().is2xxSuccessful()));
        List<Number> ids = JsonPath.read(train, "$[*].id");
        sender.cancelMovement(ids.getFirst().longValue()).andExpect(status().isOk());
        turn();
        target.troops().andExpect(jsonPath("$.incoming.length()").value(1));
        turn();
        String report = sender.newestReport("ATTACK");
        assertThat(report).contains("\"AXEMAN\":7");
    }

    @Test
    void aStrangerCanNotTakeItBackNorLearnThatItExists() throws Exception {
        long attack = send("ATTACK", "{\"AXEMAN\":10}");
        String known = body(target.cancelMovement(attack).andExpect(status().isNotFound()));
        String unknown =
                body(target.cancelMovement(attack + 1_000_000).andExpect(status().isNotFound()));
        assertThat(JsonPath.<String>read(known, "$.code"))
                .isEqualTo(JsonPath.<String>read(unknown, "$.code"));
    }

    @Test
    void takingBackIsRefusedOnceTheTurnHasBegun() throws Exception {
        long attack = send("ATTACK", "{\"AXEMAN\":10}");
        assertThat(lock.enter(Duration.ZERO)).isTrue();
        engine.request();
        CompletableFuture<Boolean> turn = CompletableFuture.supplyAsync(engine::step);
        while (!lock.running()) {
            Thread.onSpinWait();
        }
        sender.cancelMovement(attack)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TURN_RUNNING"));
        lock.leave();
        assertThat(turn.get(20, TimeUnit.SECONDS)).isTrue();
        target.troops().andExpect(jsonPath("$.incoming.length()").value(1));
    }

    // ---- a turn of warning ----

    @Test
    void anAttackOnAPlayerLandsInTheNextTurnAtTheEarliest() throws Exception {
        String preview =
                body(
                        sender.previewCommand("ATTACK", targetAt, "{\"AXEMAN\":10}")
                                .andExpect(jsonPath("$.dayAdded").value(true)));
        long walk = number(preview, "$.travelSeconds").longValue();
        assertThat(walk).as("the way itself").isLessThan(3600);
        assertThat(Instant.parse(JsonPath.read(preview, "$.arriveAt")))
                .isEqualTo(opened.plus(DAY).plusSeconds(walk));

        send("ATTACK", "{\"AXEMAN\":10}");
        turn();
        turn();
        // home by the way he really walked, within the turn of the battle
        sender.troops()
                .andExpect(jsonPath("$.outgoing").isEmpty())
                .andExpect(jsonPath("$.incoming").isEmpty());
    }

    @Test
    void aRaidOnBarbariansLandsAtOnce() throws Exception {
        int[] free = TestFields.freeFieldNear(jdbc, targetAt.x(), targetAt.y());
        Coordinates camp = new Coordinates(free[0], free[1]);
        barbarians.spawnAt(camp);
        sender.command("ATTACK", camp, "{\"AXEMAN\":10}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.dayAdded").value(false));
        turn();
        assertThat(sender.reportKinds()).contains("ATTACK");
    }

    @Test
    void anAttackThatWalksLongerThanATurnGetsNoDayMore() throws Exception {
        jdbc.sql("update world_settings set unit_speed = 0.01").update();
        worldService.reload();
        try {
            sender.command("ATTACK", targetAt, "{\"AXEMAN\":10}")
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.dayAdded").value(false));
        } finally {
            jdbc.sql("update world_settings set unit_speed = 1").update();
            worldService.reload();
        }
    }

    // ---- helpers ----

    private long send(String kind, String units) throws Exception {
        return number(
                        body(sender.command(kind, targetAt, units).andExpect(status().isCreated())),
                        "$.id")
                .longValue();
    }

    private void transport() throws Exception {
        sender.browser
                .post(
                        sender.villagePath() + "/transports",
                        """
                        {"target":{"x":%d,"y":%d},"wood":500,"clay":0,"iron":0}\
                        """
                                .formatted(targetAt.x(), targetAt.y()))
                .andExpect(status().isCreated());
    }

    private void turn() {
        engine.request();
        assertThat(engine.step()).isTrue();
    }

    private int messages(TestPlayer player) {
        return sent.toPlayer(player.playerId).size();
    }

    private Instant protectTheSender() {
        Instant until = opened.plus(Duration.ofDays(5));
        jdbc.sql("update player set protected_until = ? where id = ?")
                .params(Timestamp.from(until), sender.playerId)
                .update();
        return until;
    }

    private Instant protection() {
        return jdbc.sql("select protected_until from player where id = ?")
                .param(sender.playerId)
                .query(Timestamp.class)
                .single()
                .toInstant();
    }

    private int events() {
        return jdbc.sql(
                        "select count(*) from game_event where kind = 'MOVEMENT_ARRIVE' and status"
                                + " = 'PENDING'")
                .query(Integer.class)
                .single();
    }

    /** GET everything a player can ask, about himself, about the sender and about the target. */
    private Map<String, String> answers(TestPlayer player) throws Exception {
        Map<String, String> answers = new LinkedHashMap<>();
        for (String path : paths()) {
            if (path.contains("{") && !path.matches(".*\\{(villageId|id|playerId|guildId)}.*")) {
                continue;
            }
            for (TestPlayer about : List.of(player, target, sender)) {
                boolean village = path.contains("/villages/") || path.endsWith("/{villageId}");
                String url =
                        path.replaceAll("\\{guildId}", String.valueOf(guild))
                                .replaceAll(
                                        "\\{\\w+}",
                                        String.valueOf(village ? about.villageId : about.playerId));
                if (path.equals("/api/map")) {
                    url +=
                            "?x=%d&y=%d&w=20&h=20"
                                    .formatted(
                                            Math.max(0, targetAt.x() - 10),
                                            Math.max(0, targetAt.y() - 10));
                } else if (path.equals("/api/offers")) {
                    url += "?fromVillageId=" + about.villageId;
                }
                String answer =
                        player.browser.get(url).andReturn().getResponse().getContentAsString();
                answers.merge(path, about.playerId + ": " + answer, (a, b) -> a + "\n" + b);
                if (url.equals(path)) {
                    break; // about nobody in particular
                }
            }
        }
        return answers;
    }

    private static List<String> paths() throws IOException {
        Map<String, Map<String, Object>> paths = JsonPath.read(Files.readString(API), "$.paths");
        return paths.entrySet().stream()
                .filter(path -> path.getValue().containsKey("get"))
                .map(Map.Entry::getKey)
                .filter(path -> !path.startsWith("/api/admin") && !path.startsWith("/api/dev"))
                .filter(path -> !RESTLESS.contains(path))
                .toList();
    }

    private void guild(String name, TestPlayer... members) {
        String tag = Long.toString(System.nanoTime(), 36);
        guild =
                jdbc.sql(
                                "insert into guild (name, tag, created_at) values (?, ?, now())"
                                        + " returning id")
                        .param(name + " " + tag)
                        .param(tag.substring(tag.length() - 4))
                        .query(Long.class)
                        .single();
        for (TestPlayer member : members) {
            jdbc.sql(
                            "insert into guild_member (player_id, guild_id, role, joined_at)"
                                    + " values (?, ?, ?, now())")
                    .params(member.playerId, guild, member == members[0] ? "LEADER" : "MEMBER")
                    .update();
        }
    }
}
