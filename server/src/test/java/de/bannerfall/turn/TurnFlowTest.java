package de.bannerfall.turn;

import static de.bannerfall.TestPlayer.body;
import static de.bannerfall.TestPlayer.number;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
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
import de.bannerfall.event.EventProcessor;
import de.bannerfall.event.EventScheduler;
import de.bannerfall.event.GameEventKind;
import de.bannerfall.gamedata.BuildingType;
import de.bannerfall.gamedata.UnitType;
import de.bannerfall.notify.PlayerConnections;
import de.bannerfall.world.WorldPhase;
import de.bannerfall.world.WorldService;
import jakarta.servlet.ServletInputStream;
import java.io.InputStream;
import java.lang.reflect.Proxy;
import java.net.CookieManager;
import java.net.HttpCookie;
import java.net.Socket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.DelegatingServletInputStream;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.AbstractWebSocketHandler;
import tools.jackson.databind.json.JsonMapper;

/**
 * A round in turns with two players (02-game-rules §35.2): the game stands still, runs a day when
 * both are ready or the timer is up, keeps requests out meanwhile and survives being cut off.
 */
@IntegrationTest
@ExtendWith(TurnWorld.class)
class TurnFlowTest {

    private static final Duration DAY = Duration.ofHours(24);
    private static final ZoneId BERLIN = ZoneId.of("Europe/Berlin");
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final MediaType FORM = MediaType.APPLICATION_FORM_URLENCODED;

    @LocalServerPort int port;
    @Autowired MockMvc mockMvc;
    @Autowired MutableClock wall;
    @Autowired Clock game;
    @Autowired JdbcClient jdbc;
    @Autowired WorldService worldService;
    @Autowired EventProcessor processor;
    @Autowired EventScheduler scheduler;
    @Autowired PlatformTransactionManager transactions;
    @Autowired TestEventHandler testEvents;
    @Autowired SentMessages sent;
    @Autowired PlayerConnections connections;
    @Autowired TurnStore turns;
    @Autowired TurnLock lock;

    @Autowired
    @Qualifier("requestMappingHandlerMapping") RequestMappingHandlerMapping mappings;

    @Autowired TurnEngine engine;

    private Host host;
    private TestPlayer alice;
    private TestPlayer bob;
    private Instant opened;
    private WebSocketHandler line;
    private WebSocketSession session;

    @BeforeEach
    void setUp() throws Exception {
        host = new Host(mockMvc);
        testEvents.reset();
        opened = turns.current().gameNow();
        alice = TestPlayer.register(mockMvc);
        bob = TestPlayer.register(mockMvc);
        engine.step(); // after a change of the pace the timer starts new: not inside a test
    }

    @AfterEach
    void hangUp() throws Exception {
        testEvents.reset();
        disconnect();
    }

    // ---- the game stands still ----

    @Test
    void theGameStandsStillWhateverTheClockOnTheWallSays() throws Exception {
        String before = body(alice.village());
        alice.enqueueOk(BuildingType.WOODCUTTER);
        wall.advance(Duration.ofDays(3));
        processor.processRound(game.instant());

        assertThat(game.instant()).isEqualTo(opened);
        String after = body(alice.village());
        assertThat(wood(after)).isLessThan(wood(before)); // paid, and nothing came in
        alice.village().andExpect(jsonPath("$.buildQueue.length()").value(1));
        assertThat(engine.step()).isFalse();
    }

    @Test
    void anotherWorldKnowsNoTurns() throws Exception {
        jdbc.sql("update world_settings set mode = 'STANDARD'").update();
        jdbc.sql("update turn_state set game_now = null").update();
        worldService.reload();
        turns.reload();
        alice.browser
                .get("/api/turn")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("NOT_IN_TURNS"));
        alice.browser.get("/api/world").andExpect(jsonPath("$.turn").value(nullValue()));
        assertThat(engine.step()).isFalse();
        wall.advance(Duration.ofSeconds(5));
        assertThat(game.instant()).isEqualTo(wall.instant());
    }

    // ---- ready and away ----

    @Test
    void theTurnRunsWhenBothAreReadyAndADayHasPassed() throws Exception {
        long order = alice.enqueueOk(BuildingType.WOODCUTTER);
        ready(alice);
        assertThat(engine.step()).isFalse();
        turn(bob)
                .andExpect(jsonPath("$.me").value("PLANNING"))
                .andExpect(jsonPath("$.turn.number").value(1))
                .andExpect(state(alice, "READY"))
                .andExpect(state(bob, "PLANNING"));

        ready(bob);
        assertThat(engine.step()).isTrue();

        assertThat(game.instant()).isEqualTo(opened.plus(DAY));
        turn(alice)
                .andExpect(jsonPath("$.me").value("PLANNING"))
                .andExpect(jsonPath("$.turn.number").value(2))
                .andExpect(jsonPath("$.turn.running").value(false))
                .andExpect(jsonPath("$.turn.gameNow").value(opened.plus(DAY).toString()));
        assertThat(
                        jdbc.sql("select count(*) from build_order where id = ?")
                                .param(order)
                                .query(Integer.class)
                                .single())
                .isZero();
        assertThat(engine.step()).as("the new turn waits for both").isFalse();
    }

    @Test
    void readyCanBeTakenBackAndOrdersAfterItLeaveItAsItIs() throws Exception {
        ready(alice);
        alice.enqueueOk(BuildingType.WOODCUTTER);
        turn(alice).andExpect(jsonPath("$.me").value("READY"));
        alice.browser
                .put("/api/turn/ready", "{\"ready\":false}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.me").value("PLANNING"));
        ready(bob);
        assertThat(engine.step()).isFalse();
    }

    @Test
    void nobodyWaitsForWhoIsAwayAndHeStaysAwayUntilHeIsReadyHimself() throws Exception {
        away(bob, true);
        ready(alice);
        assertThat(engine.step()).isTrue();
        turn(alice).andExpect(state(bob, "AWAY")).andExpect(state(alice, "PLANNING"));

        // he may still give orders, and whoever says he is ready is here
        bob.enqueueOk(BuildingType.WOODCUTTER);
        turn(bob).andExpect(jsonPath("$.me").value("AWAY"));
        ready(bob);
        turn(bob).andExpect(jsonPath("$.me").value("READY"));
        assertThat(engine.step()).isFalse();
        ready(alice);
        assertThat(engine.step()).isTrue();
        turn(bob).andExpect(jsonPath("$.me").value("PLANNING"));
    }

    @Test
    void withEverybodyAwayNobodyIsReady() throws Exception {
        away(alice, true);
        away(bob, true);
        assertThat(engine.step()).isFalse();
        assertThat(turns.current().number()).isEqualTo(1);
    }

    @Test
    void whoIsBannedHasNoVillageOrIsAGoneAccountIsNotWaitedFor() throws Exception {
        ready(alice);
        jdbc.sql(
                        "update account set banned_until = ? where id = (select account_id from"
                                + " player where id = ?)")
                .params(Timestamp.from(wall.instant().plus(Duration.ofHours(1))), bob.playerId)
                .update();
        assertThat(engine.step()).isTrue();

        // the ban is over by the clock on the wall, not the game's
        wall.advance(Duration.ofHours(2));
        ready(alice);
        assertThat(engine.step()).isFalse();
        jdbc.sql("update player set village_count = 0 where id = ?").param(bob.playerId).update();
        assertThat(engine.step()).isTrue();
    }

    @Test
    void theLastOneIsToldOncePerTurnThatEverybodyWaitsForHim() throws Exception {
        assertThat(waitingFor(bob)).isZero();
        ready(alice);
        engine.step();
        engine.step();
        assertThat(waitingFor(bob)).isEqualTo(1);
        assertThat(waitingFor(alice)).isZero();
        alice.browser.put("/api/turn/ready", "{\"ready\":false}");
        engine.step();
        ready(alice);
        engine.step();
        assertThat(waitingFor(bob)).as("not again in the same turn").isEqualTo(1);
        ready(bob);
        engine.step();
        ready(alice);
        engine.step();
        assertThat(waitingFor(bob)).isEqualTo(2);
    }

    @Test
    void openPagesAreToldWhenSomebodyJoinsStartsAgainOrIsBannedAndWhenTheBanRunsOut()
            throws Exception {
        assertThat(toldOfAChange()).as("nothing has changed").isFalse();
        TestPlayer carol = TestPlayer.register(mockMvc);
        assertThat(toldOfAChange()).as("joined").isTrue();
        assertThat(toldOfAChange()).as("told once").isFalse();

        // the last village is lost, and the player starts again
        jdbc.sql("update village set player_id = null where id = ?")
                .param(carol.villageId)
                .update();
        jdbc.sql("update player set village_count = 0 where id = ?").param(carol.playerId).update();
        assertThat(toldOfAChange()).as("without a village").isTrue();
        carol.browser
                .post("/api/me/respawn", "{\"nearGuild\":false}")
                .andExpect(status().is2xxSuccessful());
        assertThat(toldOfAChange()).as("started again").isTrue();
        turn(carol).andExpect(jsonPath("$.me").value("PLANNING"));

        Instant until = wall.instant().plus(Duration.ofHours(1));
        host.post(
                        "/api/admin/players/" + carol.playerId + "/ban",
                        "{\"until\":\"" + until + "\",\"reason\":\"test\"}")
                .andExpect(status().isOk());
        assertThat(toldOfAChange()).as("banned").isTrue();
        wall.set(until.plusSeconds(1));
        assertThat(toldOfAChange()).as("the ban is over").isTrue();
    }

    // ---- the timer at a table ----

    @Test
    void theTableTimerRunsOnlyWhileSomebodyIsConnected() throws Exception {
        engine.step();
        assertThat(turns.current().deadline()).isNull();
        connect();
        engine.step();
        Instant first = wall.instant();
        assertThat(turns.current().deadline()).isEqualTo(first.plus(Duration.ofMinutes(4)));

        wall.advance(Duration.ofMinutes(1));
        disconnect();
        engine.step();
        assertThat(turns.current().deadline()).isNull();
        turn(alice).andExpect(jsonPath("$.turn.timeLeftSeconds").value(180));
        wall.advance(Duration.ofHours(9));
        assertThat(engine.step()).as("a night with nobody there").isFalse();

        connect();
        engine.step();
        assertThat(turns.current().deadline())
                .isEqualTo(wall.instant().plus(Duration.ofMinutes(3)));
        wall.advance(Duration.ofMinutes(3));
        assertThat(engine.step()).isTrue();
        assertThat(turns.current().number()).isEqualTo(2);
        assertThat(turns.current().deadline())
                .isEqualTo(wall.instant().plus(Duration.ofMinutes(4)));
    }

    @Test
    void aDeadlineThatPassedWhileTheServerWasOffIsOneTurn() throws Exception {
        connect();
        engine.step();
        disconnect();
        wall.advance(Duration.ofHours(10));
        turns.reload();
        assertThat(engine.step()).isTrue();
        assertThat(engine.step()).isFalse();
        assertThat(turns.current().number()).isEqualTo(2);
        assertThat(turns.current().deadline()).as("nobody is connected").isNull();
    }

    @Test
    void theHostStopsTheTimerAndLetsItGoOnWithWhatWasLeft() throws Exception {
        connect();
        engine.step();
        wall.advance(Duration.ofMinutes(3));
        host.put("/api/admin/turn", "{\"stopped\":true}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.turn.stopped").value(true))
                .andExpect(jsonPath("$.turn.deadline").value(nullValue()))
                .andExpect(jsonPath("$.turn.timeLeftSeconds").value(60));
        wall.advance(Duration.ofHours(1));
        assertThat(engine.step()).isFalse();

        // ready still counts
        ready(alice);
        ready(bob);
        assertThat(engine.step()).isTrue();
        assertThat(turns.current().deadline()).isNull();

        host.put("/api/admin/turn", "{\"stopped\":false}").andExpect(status().isOk());
        engine.step();
        assertThat(turns.current().deadline())
                .isEqualTo(wall.instant().plus(Duration.ofMinutes(4)));
    }

    @Test
    void otherMinutesStartTheTimerAnew() throws Exception {
        connect();
        engine.step();
        wall.advance(Duration.ofMinutes(5)); // it is up, but the host was faster
        host.put("/api/admin/turn", "{\"minutes\":10}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.turn.minutes").value(10));
        assertThat(engine.step()).isFalse();
        assertThat(turns.current().deadline())
                .isEqualTo(wall.instant().plus(Duration.ofMinutes(10)));
    }

    @Test
    void theHostRunsTheTurnNow() throws Exception {
        host.post("/api/admin/turn/run", "").andExpect(status().isAccepted());
        assertThat(engine.step()).isTrue();
        assertThat(engine.step()).as("once").isFalse();
        assertThat(turns.current().number()).isEqualTo(2);
    }

    // ---- by the day ----

    @Test
    void byTheDayTheTurnsRunAtTheHoursAlsoWithNobodyThere() throws Exception {
        LocalDate day = wall.instant().atZone(BERLIN).toLocalDate().plusDays(1);
        wall.set(at(day, 9));
        daily();
        assertThat(turns.current().deadline()).isEqualTo(at(day, 12));

        wall.set(at(day, 12).plusSeconds(1));
        assertThat(engine.step()).isTrue();
        assertThat(turns.current().deadline()).isEqualTo(at(day, 20));
        assertThat(engine.step()).isFalse();
    }

    @Test
    void byTheDayATurnRunEarlyStandsForTheComingHour() throws Exception {
        LocalDate day = wall.instant().atZone(BERLIN).toLocalDate().plusDays(1);
        wall.set(at(day, 9));
        daily();
        ready(alice);
        ready(bob);
        assertThat(engine.step()).isTrue();
        assertThat(turns.current().deadline()).isEqualTo(at(day, 20));

        // and once more: still only the coming hour is used up
        ready(alice);
        ready(bob);
        assertThat(engine.step()).isTrue();
        assertThat(turns.current().deadline()).isEqualTo(at(day, 20));
    }

    @Test
    void hoursChangedRightBeforeATurnDoNotSetTheTimerTwice() throws Exception {
        LocalDate day = wall.instant().atZone(BERLIN).toLocalDate().plusDays(1);
        wall.set(at(day, 9));
        daily();
        ready(alice);
        ready(bob);
        host.put("/api/admin/turn", "{\"hours\":[13,21]}").andExpect(status().isOk());
        assertThat(engine.step()).isTrue();
        assertThat(turns.current().deadline()).isEqualTo(at(day, 21));

        assertThat(engine.step()).isFalse();
        assertThat(turns.current().deadline()).isEqualTo(at(day, 21));
    }

    @Test
    void ofTwoChangesTheLaterOneCountsWhicheverIsHeardOfFirst() {
        new TransactionTemplate(transactions)
                .executeWithoutResult(status -> {
                    TransactionSynchronizationManager.registerSynchronization(
                            new TransactionSynchronization() {
                                @Override
                                public void afterCommit() {
                                    // the first change is stored, but nobody has heard of it yet
                                    CompletableFuture.runAsync(() ->
                                                    turns.change(state -> state.withStopped(true)))
                                            .join();
                                }
                            });
                    turns.change(state -> state.withDeadline(wall.instant()));
                });
        TurnState heard = turns.current();
        turns.reload();
        assertThat(heard).isEqualTo(turns.current());
        assertThat(heard.stopped()).isTrue();
    }

    // ---- the lock ----

    @Test
    void theTurnWaitsForARequestThatIsBeingAnswered() throws Exception {
        ready(alice);
        ready(bob);
        assertThat(lock.enter(Duration.ZERO)).isTrue(); // a request that has passed the filter
        CompletableFuture<Boolean> turn = CompletableFuture.supplyAsync(engine::step);
        await(lock::running);
        assertThat(turns.current().running()).as("not begun").isFalse();
        // what comes now is too late for this turn
        alice.enqueue(BuildingType.WOODCUTTER)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TURN_RUNNING"));
        lock.leave();
        assertThat(turn.get(20, TimeUnit.SECONDS)).isTrue();
        alice.enqueueOk(BuildingType.WOODCUTTER);
    }

    @Test
    void aLoginThatSendsItsBodySlowlyDoesNotHoldTheTurnUp() throws Exception {
        try (SlowRequest login =
                new SlowRequest(port, "/api/auth/login", "XSRF-TOKEN=x", "x", "{\"username\":")) {
            assertTheTurnCanBegin();
            assertThat(login.finish("\"Nobody\",\"password\":\"wrong-password\"}"))
                    .contains("401", "BAD_CREDENTIALS");
        }
    }

    @Test
    void anOrderThatIsSentSlowlyDoesNotHoldTheTurnUpAndCountsOnceItIsThere() throws Exception {
        HttpPlayer dora = HttpPlayer.register(port);
        try (SlowRequest order =
                new SlowRequest(
                        port,
                        "/api/villages/" + dora.villageId() + "/build-orders",
                        dora.cookies(),
                        dora.csrf(),
                        "{\"building\":")) {
            assertTheTurnCanBegin();
            assertThat(order.finish("\"WOODCUTTER\"}")).contains("201");
        }
        assertThat(
                        jdbc.sql("select count(*) from build_order where village_id = ?")
                                .param(dora.villageId())
                                .query(Integer.class)
                                .single())
                .isEqualTo(1);
    }

    @Test
    void aBodyThatDripsForeverIsGivenUp() throws Exception {
        var request =
                new MockHttpServletRequest("POST", "/api/auth/login") {
                    @Override
                    public ServletInputStream getInputStream() {
                        return new DelegatingServletInputStream(new Drip());
                    }
                };
        var response = new MockHttpServletResponse();
        var filter = new TurnFilter(turns, lock, Duration.ZERO, Duration.ofMillis(50));

        filter.doFilter(
                request,
                response,
                (passed, answer) -> {
                    throw new AssertionError("passed on");
                });

        assertThat(response.getStatus()).isEqualTo(400);
        assertThat(response.getContentAsString()).contains("BAD_REQUEST");
        assertThat(lock.begin(Duration.ZERO)).as("no share is held").isTrue();
        lock.end();
    }

    @Test
    void aFormIsLeftToWhoeverTakesItBecauseItsFieldsCanOnlyBeReadOnce() throws Exception {
        List<String> forms =
                mappings.getHandlerMethods().keySet().stream()
                        .filter(mapping ->
                                mapping.getConsumesCondition().getConsumableMediaTypes().stream()
                                        .anyMatch(FORM::includes))
                        .flatMap(mapping -> mapping.getPatternValues().stream())
                        .toList();
        assertThat(forms).contains("/api/auth/backchannel-logout");
        var filter = new TurnFilter(turns, lock, Duration.ZERO, Duration.ofSeconds(1));
        for (String path : forms) {
            var request = new MockHttpServletRequest("POST", path);
            request.setContent("logout_token=x".getBytes(StandardCharsets.UTF_8));
            var passedOn = new MockFilterChain();

            filter.doFilter(request, new MockHttpServletResponse(), passedOn);

            assertThat(passedOn.getRequest()).as(path).isSameAs(request);
        }
    }

    /** Always one more byte. */
    private static final class Drip extends InputStream {

        @Override
        public int read() {
            return ' ';
        }

        @Override
        public int read(byte[] buffer, int offset, int length) {
            buffer[offset] = ' ';
            return 1;
        }
    }

    @Test
    void readingWaitsForTheTurnAndSeesAllOfIt() throws Exception {
        Browser visitor = Browser.open(mockMvc);
        assertThat(lock.begin(Duration.ZERO)).isTrue();
        CompletableFuture<String> read =
                CompletableFuture.supplyAsync(() -> {
                    try {
                        return body(turn(alice).andExpect(status().isOk()));
                    } catch (Exception e) {
                        throw new IllegalStateException(e);
                    }
                });
        // chatting and the public status are apart from the game's time
        visitor.get("/api/world/status").andExpect(status().isOk());
        alice.browser.get("/api/messages/conversations").andExpect(status().isOk());
        alice.browser
                .put("/api/turn/ready", "{\"ready\":true}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TURN_RUNNING"));
        assertThat(read).isNotDone();
        new TransactionTemplate(transactions)
                .executeWithoutResult(
                        status -> turns.change(state -> state.next(opened.plus(DAY), null)));
        lock.end();
        assertThat(number(read.get(20, TimeUnit.SECONDS), "$.turn.number").intValue()).isEqualTo(2);
    }

    // ---- cut off ----

    @Test
    void aTurnCutOffHalfWayGoesOnWhereItStoppedAndDoesNothingTwice() throws Exception {
        schedule(9101L, opened.plus(Duration.ofHours(3)));
        schedule(9102L, opened.plus(Duration.ofHours(20)));
        schedule(9103L, opened.plus(Duration.ofHours(25)));
        // as the process left it: begun, the first event done, the game's time not kept
        new TransactionTemplate(transactions)
                .executeWithoutResult(status -> turns.change(TurnState::started));
        processor.processDue(opened.plus(Duration.ofHours(3)));
        assertThat(testEvents.handledRefs()).containsExactly(9101L);
        turns.reload();

        assertThat(engine.step()).isTrue();

        assertThat(testEvents.handledRefs()).containsExactly(9101L, 9102L);
        assertThat(game.instant()).isEqualTo(opened.plus(DAY));
        assertThat(turns.current().number()).isEqualTo(2);
        assertThat(turns.current().running()).isFalse();
    }

    @Test
    void aServerStartedInTheMiddleOfATurnLetsNobodyIn() throws Exception {
        new TransactionTemplate(transactions)
                .executeWithoutResult(status -> turns.change(TurnState::started));
        TurnLock restarted = new TurnLock(turns);
        assertThat(restarted.enter(Duration.ZERO)).isFalse();
        restarted.end();
        assertThat(restarted.enter(Duration.ZERO)).isTrue();
    }

    @Test
    void everythingDueInTheDayHappensInItsOrderAndWhatFollowsFromIt() throws Exception {
        schedule(9202L, opened.plus(DAY));
        schedule(9201L, opened.plusSeconds(1));
        schedule(9203L, opened.plus(DAY).plusMillis(1));
        runTurn();
        assertThat(testEvents.handledRefs()).containsExactly(9201L, 9202L);
        runTurn();
        assertThat(testEvents.handledRefs()).containsExactly(9201L, 9202L, 9203L);
    }

    // ---- the end ----

    @Test
    void theWorldEndsWithItsLastTurn() throws Exception {
        host.put("/api/admin/turn", "{\"limit\":2}").andExpect(status().isOk());
        runTurn();
        assertThat(worldService.phase()).isEqualTo(WorldPhase.OPEN);
        ready(alice);
        runTurn();
        assertThat(worldService.phase()).isEqualTo(WorldPhase.ENDED);
        assertThat(turns.current().number()).isEqualTo(2);
        assertThat(
                        jdbc.sql("select ended_at from world_result")
                                .query(Timestamp.class)
                                .single()
                                .toInstant())
                .as("the result is dated by the clock on the wall")
                .isEqualTo(wall.instant());
        alice.enqueue(BuildingType.WOODCUTTER).andExpect(jsonPath("$.code").value("WORLD_ENDED"));
        assertThat(engine.step()).isFalse();

        // taken back, it goes on without the limit it has reached
        host.post("/api/admin/world-end/reopen", "").andExpect(status().isOk());
        turn(alice)
                .andExpect(jsonPath("$.turn.number").value(3))
                .andExpect(jsonPath("$.turn.limit").value(nullValue()))
                .andExpect(jsonPath("$.me").value("PLANNING"));
        runTurn();
        assertThat(worldService.phase()).isEqualTo(WorldPhase.OPEN);
        assertThat(turns.current().number()).isEqualTo(4);
    }

    @Test
    void aVictoryEndsTheWorldAtTheEndOfTheTurnThatIsCountedWhole() throws Exception {
        jdbc.sql("update statistics_since set since = ?")
                .param(Timestamp.from(opened.minus(DAY)))
                .update();
        jdbc.sql("update village set keep = false where player_id is not null").update();
        jdbc.sql("update village set keep = true where id = ?").param(alice.villageId).update();
        victory("KEEPS", 1, 1, 0);
        try {
            runTurn();
            assertThat(worldService.phase()).isEqualTo(WorldPhase.ENDED);
            assertThat(game.instant()).isEqualTo(opened.plus(DAY));
            assertThat(turns.current().deadline()).isNull();
            assertThat(jdbc.sql("select day from world_day").query(LocalDate.class).list())
                    .containsExactly(LocalDate.ofInstant(opened, java.time.ZoneOffset.UTC));
        } finally {
            jdbc.sql("update village set keep = false where id = ?")
                    .param(alice.villageId)
                    .update();
            jdbc.sql("delete from village where keep and player_id is null").update();
            victory("DOMINATION", 5, 51, 48);
        }
    }

    @Test
    void theHostEndsItAtOnceAndReopensTheSameTurn() throws Exception {
        runTurn();
        alice.enqueueOk(BuildingType.WOODCUTTER);
        host.post("/api/admin/world-end/now", "").andExpect(status().isOk());
        assertThat(worldService.phase()).isEqualTo(WorldPhase.ENDED);
        wall.advance(Duration.ofDays(2));
        host.post("/api/admin/world-end/reopen", "").andExpect(status().isOk());
        turn(alice)
                .andExpect(jsonPath("$.turn.number").value(2))
                .andExpect(jsonPath("$.turn.limit").value(40));
        assertThat(game.instant()).isEqualTo(opened.plus(DAY));
        alice.village().andExpect(jsonPath("$.buildQueue.length()").value(1));
    }

    @Test
    void theLimitCanNotLieBehindAndADateIsRefused() throws Exception {
        runTurn();
        runTurn();
        host.put("/api/admin/turn", "{\"limit\":2}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TURN_LIMIT_PASSED"));
        host.put("/api/admin/turn", "{\"limit\":3}").andExpect(status().isOk());
        host.put(
                        "/api/admin/world-end",
                        "{\"endsAt\":\"%s\"}".formatted(opened.plus(Duration.ofDays(9))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION"));
    }

    @Test
    void theModeStaysAndASoloWorldHasNoTurns() throws Exception {
        settings(Map.of("mode", "STANDARD"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("WORLD_ALREADY_OPEN"));
        settings(Map.of("soloMode", true)).andExpect(status().isBadRequest());
        settings(Map.of("turnMinutes", 6)).andExpect(status().isOk());
        turn(alice).andExpect(jsonPath("$.turn.minutes").value(6));
    }

    // ---- what a turn brought ----

    @Test
    void theSummaryTellsWhatTheTurnBroughtAndTheTurnItselfOnlySaysThatItRunsAndIsOver()
            throws Exception {
        TurnWorld.stock(jdbc, alice, opened);
        jdbc.sql("update village set b_barracks = 5, b_farm = 20 where id = ?")
                .param(alice.villageId)
                .update();
        alice.enqueueOk(BuildingType.WOODCUTTER);
        alice.recruitOk(UnitType.SPEARMAN, 2);
        alice.browser
                .get("/api/turn/summary")
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TURN_SUMMARY_NOT_FOUND"));
        int before = sent.toPlayer(alice.playerId).size();

        runTurn();

        List<String> messages = sent.toPlayer(alice.playerId);
        assertThat(messages.subList(before, messages.size()))
                .satisfiesExactly(
                        first -> assertThat(first.toString()).contains("TURN_RUNS"),
                        second -> assertThat(second.toString()).contains("TURN_DONE"));
        alice.browser
                .get("/api/turn/summary")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.turn").value(1))
                .andExpect(jsonPath("$.from").value(opened.toString()))
                .andExpect(jsonPath("$.to").value(opened.plus(DAY).toString()))
                .andExpect(jsonPath("$.playedAt").value(wall.instant().toString()))
                .andExpect(jsonPath("$.builds.length()").value(1))
                .andExpect(jsonPath("$.builds[0].building").value("WOODCUTTER"))
                .andExpect(jsonPath("$.trained.length()").value(1))
                .andExpect(jsonPath("$.trained[0].unit").value("SPEARMAN"))
                .andExpect(jsonPath("$.trained[0].count").value(2));
        bob.browser
                .get("/api/turn/summary")
                .andExpect(jsonPath("$.builds").isEmpty())
                .andExpect(jsonPath("$.trained").isEmpty());

        runTurn();
        alice.browser.get("/api/turn/summary").andExpect(jsonPath("$.turn").value(2));
        alice.browser
                .get("/api/turn/summary?turn=1")
                .andExpect(jsonPath("$.builds.length()").value(1));
        assertThat(jdbc.sql("select count(*) from turn_note").query(Integer.class).single())
                .isZero();
    }

    @Test
    void whoRegistersMeanwhileJoinsTheTurnThatIsPlanned() throws Exception {
        ready(alice);
        ready(bob);
        TestPlayer carol = TestPlayer.register(mockMvc);
        assertThat(engine.step()).isFalse();
        turn(carol).andExpect(jsonPath("$.me").value("PLANNING"));
        assertThat(
                        jdbc.sql("select protected_until from player where id = ?")
                                .param(carol.playerId)
                                .query(Timestamp.class)
                                .single()
                                .toInstant())
                .as("protected in the game's time")
                .isEqualTo(
                        opened.plus(
                                Duration.ofHours(
                                        worldService.settings().beginnerProtectionHours())));
    }

    // ---- days are turns ----

    @Test
    void theStatisticsHaveADayPerTurnAndNoUnfinishedOne() throws Exception {
        jdbc.sql("update statistics_since set since = ?")
                .param(Timestamp.from(opened.minus(DAY)))
                .update();
        runTurn();
        runTurn();
        wall.advance(Duration.ofDays(5));
        String history = body(bob.browser.get("/api/players/" + alice.playerId + "/history"));
        LocalDate first = LocalDate.ofInstant(opened, java.time.ZoneOffset.UTC);
        assertThat(JsonPath.<List<String>>read(history, "$.days[*].day"))
                .containsExactly(first.toString(), first.plusDays(1).toString());
    }

    @Test
    void theChronicleCountsTurns() throws Exception {
        host.put("/api/admin/turn", "{\"limit\":3}").andExpect(status().isOk());
        runTurn();
        runTurn();
        runTurn();
        String chronicle = body(alice.browser.get("/api/chronicle").andExpect(status().isOk()));
        assertThat(JsonPath.<List<Integer>>read(chronicle, "$.map.frameDays"))
                .containsExactly(0, 1, 2, 3);
        assertThat(
                        jdbc.sql("select day from chronicle_event where kind = 'WORLD_ENDED'")
                                .query(Integer.class)
                                .single())
                .isEqualTo(3);
    }

    @Test
    void theExchangeHasANewStockEveryTurn() throws Exception {
        TurnWorld.stock(jdbc, alice, opened);
        exchange(100).andExpect(status().isOk());
        String market = body(alice.browser.get(alice.villagePath() + "/market"));
        int cap = number(market, "$.exchange.dailyCap").intValue();
        exchange(cap)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXCHANGE_LIMIT"));
        wall.advance(Duration.ofDays(2));
        exchange(cap).andExpect(jsonPath("$.code").value("EXCHANGE_LIMIT"));
        runTurn();
        TurnWorld.stock(jdbc, alice, game.instant());
        exchange(cap).andExpect(status().isOk());
    }

    private ResultActions exchange(int amount) throws Exception {
        return alice.browser.post(
                alice.villagePath() + "/market/exchange",
                "{\"give\":\"WOOD\",\"receive\":\"IRON\",\"amount\":%d}".formatted(amount));
    }

    // ---- helpers ----

    private void ready(TestPlayer player) throws Exception {
        player.browser
                .put("/api/turn/ready", "{\"ready\":true}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.me").value("READY"));
    }

    private void away(TestPlayer player, boolean away) throws Exception {
        player.browser
                .put("/api/turn/away", "{\"away\":" + away + "}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.me").value(away ? "AWAY" : "PLANNING"));
    }

    private ResultActions turn(TestPlayer player) throws Exception {
        return player.browser.get("/api/turn").andExpect(status().isOk());
    }

    private static org.springframework.test.web.servlet.ResultMatcher state(
            TestPlayer player, String state) {
        return jsonPath("$.players[?(@.id == " + player.playerId + ")].state").value(state);
    }

    /** One look of the engine; whether it told alice's pages that the turn has changed. */
    private boolean toldOfAChange() {
        long before = changesToldTo(alice);
        assertThat(engine.step()).isFalse();
        return changesToldTo(alice) > before;
    }

    private long changesToldTo(TestPlayer player) {
        return sent.toPlayer(player.playerId).stream()
                .filter(m -> m.contains("TURN_CHANGED"))
                .count();
    }

    /**
     * Only its beginning, which waits for the requests being answered: a whole turn can take long.
     */
    private void assertTheTurnCanBegin() throws Exception {
        assertThat(lock.begin(Duration.ofSeconds(3))).isTrue();
        lock.end();
    }

    /** A request over a real connection that has sent its head and the first part of its body. */
    private static final class SlowRequest implements AutoCloseable {

        private static final int LENGTH = 200;

        private final Socket socket;
        private final int sent;

        SlowRequest(int port, String path, String cookies, String csrf, String start)
                throws Exception {
            socket = new Socket("localhost", port);
            socket.setSoTimeout(20_000);
            sent = start.length();
            write(
                    String.join(
                            "\r\n",
                            "POST " + path + " HTTP/1.1",
                            "Host: localhost",
                            "Connection: close",
                            "Content-Type: application/json",
                            "Content-Length: " + LENGTH,
                            "Cookie: " + cookies,
                            "X-XSRF-TOKEN: " + csrf,
                            "",
                            start));
            Thread.sleep(500); // until it waits for the rest inside the server
        }

        /** The rest of the body, filled up with spaces; the whole answer. */
        String finish(String rest) throws Exception {
            write(rest + " ".repeat(LENGTH - sent - rest.length()));
            return new String(socket.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        }

        private void write(String text) throws Exception {
            socket.getOutputStream().write(text.getBytes(StandardCharsets.UTF_8));
            socket.getOutputStream().flush();
        }

        @Override
        public void close() throws Exception {
            socket.close();
        }
    }

    /** A player whose session is known to the real server, not only to MockMvc. */
    private record HttpPlayer(long villageId, String cookies, String csrf) {

        static HttpPlayer register(int port) throws Exception {
            CookieManager cookies = new CookieManager();
            URI base = URI.create("http://localhost:" + port);
            HttpRequest askForToken =
                    HttpRequest.newBuilder(base.resolve("/api/auth/csrf")).build();
            try (HttpClient http = HttpClient.newBuilder().cookieHandler(cookies).build()) {
                http.send(askForToken, HttpResponse.BodyHandlers.discarding());
                String player =
                        JSON.writeValueAsString(
                                Map.of(
                                        "username", Browser.uniqueUsername(),
                                        "password", Browser.PASSWORD,
                                        "inviteCode", Browser.INVITE_CODE));
                HttpResponse<String> registered =
                        http.send(
                                HttpRequest.newBuilder(base.resolve("/api/auth/register"))
                                        .header("Content-Type", "application/json")
                                        .header("X-XSRF-TOKEN", cookie(cookies, "XSRF-TOKEN"))
                                        .POST(HttpRequest.BodyPublishers.ofString(player))
                                        .build(),
                                HttpResponse.BodyHandlers.ofString());
                assertThat(registered.statusCode()).isEqualTo(201);
                http.send(askForToken, HttpResponse.BodyHandlers.discarding()); // renewed
                String csrf = cookie(cookies, "XSRF-TOKEN");
                return new HttpPlayer(
                        number(registered.body(), "$.villages[0].id").longValue(),
                        "JSESSIONID=" + cookie(cookies, "JSESSIONID") + "; XSRF-TOKEN=" + csrf,
                        csrf);
            }
        }

        private static String cookie(CookieManager cookies, String name) {
            return cookies.getCookieStore().getCookies().stream()
                    .filter(cookie -> cookie.getName().equals(name))
                    .map(HttpCookie::getValue)
                    .findFirst()
                    .orElseThrow(() -> new AssertionError("No cookie " + name));
        }
    }

    private void runTurn() {
        engine.request();
        assertThat(engine.step()).isTrue();
    }

    private void daily() throws Exception {
        host.put("/api/admin/turn", "{\"pace\":\"DAILY\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.turn.pace").value("DAILY"));
        assertThat(engine.step()).isFalse();
    }

    private long waitingFor(TestPlayer player) {
        return sent.toPlayer(player.playerId).stream()
                .filter(m -> m.contains("TURN_WAITING"))
                .count();
    }

    private void schedule(long ref, Instant at) {
        new TransactionTemplate(transactions)
                .executeWithoutResult(status -> scheduler.schedule(GameEventKind.TEST, ref, at));
    }

    private void victory(String mode, int keeps, int percent, int holdHours) {
        jdbc.sql(
                        """
                        update world_settings set victory_mode = ?, keep_count = ?, keep_percent = ?,
                            victory_hold_hours = ?
                        """)
                .params(mode, keeps, percent, holdHours)
                .update();
        worldService.reload();
    }

    /** The host's settings as they are, with {@code changes}. */
    private ResultActions settings(Map<String, Object> changes) throws Exception {
        String now = body(host.get("/api/admin/world-settings").andExpect(status().isOk()));
        Map<String, Object> all = new LinkedHashMap<>(JsonPath.<Map<String, Object>>read(now, "$"));
        all.putAll(changes);
        return host.put("/api/admin/world-settings", JSON.writeValueAsString(all));
    }

    /** A player's game connection, without a socket. */
    private void connect() throws Exception {
        java.security.Principal someone = () -> "someone";
        session =
                (WebSocketSession)
                        Proxy.newProxyInstance(
                                getClass().getClassLoader(),
                                new Class<?>[] {WebSocketSession.class},
                                (proxy, method, args) ->
                                        switch (method.getName()) {
                                            case "getId" -> "turn-flow-test";
                                            case "getPrincipal" -> someone;
                                            default -> null;
                                        });
        line = connections.decorate(new AbstractWebSocketHandler() {});
        line.afterConnectionEstablished(session);
    }

    private void disconnect() throws Exception {
        if (session != null) {
            line.afterConnectionClosed(session, CloseStatus.NORMAL);
            session = null;
        }
    }

    private static void await(java.util.function.BooleanSupplier condition) {
        long until = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        while (!condition.getAsBoolean()) {
            assertThat(System.nanoTime()).as("still waiting").isLessThan(until);
            Thread.onSpinWait();
        }
    }

    private static double wood(String village) {
        return number(village, "$.resources.wood").doubleValue();
    }

    private static Instant at(LocalDate day, int hour) {
        return day.atTime(hour, 0).atZone(BERLIN).toInstant();
    }
}
