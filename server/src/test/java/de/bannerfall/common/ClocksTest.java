package de.bannerfall.common;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Map;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

/**
 * Which clock every class goes by. In a world in turns the game's time stands still and jumps, so a
 * class that takes the wrong one breaks only there: a ban that never ends, a march dated weeks
 * away. A new class with a clock fails here until it is on one of the two lists, with its reason.
 *
 * <p>The question to answer: what is the time compared with? A column written with one clock and
 * compared with the other is a mistake even if each class alone looks right.
 */
class ClocksTest {

    private static final Path SOURCES = Path.of("src/main/java/de/bannerfall");

    /** A parameter, or a field that no parameter fills. */
    private static final Pattern CLOCK =
            Pattern.compile("(@RealTime\\s+)?\\b(Game)?Clock\\s+\\w+\\s*[,)]");

    /** The game's time: a plain {@code Clock}. */
    private static final Map<String, String> GAME =
            listed(
                    """
                    orders, movements and their events: AutomationService BannerService BattleService \
                    BuildService CommandService DismissService FarmService RecruitService \
                    ResearchService ReturnWatchService TroopsService PaladinHallMove
                    villages and what they hold at a moment: BarbarianService MapQuery NowService \
                    SpawnService VillageService StorageFullCheck PlayerUnitCount
                    merchants, offers and the stock of the day: MarketService MarketExchangeService
                    the event worker, whose events are due in game time: EventAdminService \
                    EventCleanupJob EventProcessor EventScheduler
                    the lords, who plan with the times above: NpcAdminService NpcAllies \
                    NpcLordService NpcOrderMarchHandler NpcThinkHandler HelpService OrderService
                    dates shown beside reports and events: DiplomacyService GuildBannerService \
                    GuildEnemyService ReportService ReportShareService TutorialService \
                    VillageNoteService
                    joined, left and invited beside the game, the chat line in real time: GuildService
                    days counted by turns: Chronicle StatisticsService
                    protection and the start of a village: PlayerService WorldInitializer
                    the dates of the world itself: WorldService VictoryService WorldLastHourHandler
                    orders finished at once in development: CheatService
                    how far the events are behind, beside the real start of the server: \
                    AdminStatusService
                    moves it: TurnEngine TurnStore
                    is told the time by the class that makes it: AccountGuardFilter TokenBuckets \
                    WorldSleepFilter
                    """);

    /** The clock on the wall: {@code @RealTime Clock}. */
    private static final Map<String, String> REAL =
            listed(
                    """
                    accounts, logins and bans: AccountServerClient AccountService AccountStates \
                    AdminPlayerService ExternalLoginService LoginRateLimiter LoginService \
                    SecurityConfig SetupCodeService AdminTokenLimiter PlayerService
                    limits per minute and what they record: AbuseService AuthAddressLimiter \
                    WriteRateLimiter
                    chat and messages: BroadcastService ChatService MessageService GuildService
                    pushes and the devices they go to: PushNotifier PushSender PushSubscriptionService
                    what happened to the people, not in the game: AchievementService CareerReporter
                    the server and its host: AdminAuditService AdminStatusService InvariantCheck \
                    PingController RegisteredPlayersCount ServerTimeFilter
                    the game's time follows it: GameClock
                    the opening, before any turn: WorldOpenHandler WorldOpeningService
                    nights and pauses, which worlds in turns don't have: WorldNights WorldSleep
                    the timer of a turn and who may take part: TurnEngine TurnSeats TurnService
                    when the world really ended: VictoryService
                    how long a failed event waits for its next attempt: EventProcessor
                    """);

    @Test
    void everyClassWithAClockIsListedWithItsReason() throws IOException {
        var game = new TreeSet<String>();
        var real = new TreeSet<String>();
        try (var files = Files.walk(SOURCES)) {
            for (Path file : files.filter(f -> f.toString().endsWith(".java")).toList()) {
                String name = file.getFileName().toString().replace(".java", "");
                Matcher clock = CLOCK.matcher(Files.readString(file));
                while (clock.find()) {
                    (clock.group(1) == null ? game : real).add(name);
                }
            }
        }
        assertThat(game).as("classes with the game's clock").isEqualTo(GAME.keySet());
        assertThat(real).as("classes with the real clock").isEqualTo(REAL.keySet());
    }

    @Test
    void nobodyAsksTheSystemForTheTime() throws IOException {
        Pattern system =
                Pattern.compile(
                        "(?m)^(?! *\\*).*(Instant|LocalDate|LocalDateTime|ZonedDateTime)\\.now\\(");
        try (var files = Files.walk(SOURCES)) {
            // the command line is a program of its own, without the server's clocks
            assertThat(
                            files.filter(f -> f.toString().endsWith(".java"))
                                    .filter(f -> !f.startsWith(SOURCES.resolve("cli"))))
                    .allSatisfy(f -> assertThat(Files.readString(f)).doesNotContainPattern(system));
        }
    }

    /** Class to reason, from lines of {@code reason: Class Class}. */
    private static Map<String, String> listed(String lines) {
        return lines.lines()
                .map(line -> line.split(": "))
                .flatMap(line ->
                        Arrays.stream(line[1].trim().split("\\s+"))
                                .map(name -> Map.entry(name, line[0])))
                .collect(
                        Collectors.toMap(
                                Map.Entry::getKey,
                                Map.Entry::getValue,
                                (one, two) -> one + "; " + two,
                                TreeMap::new));
    }
}
