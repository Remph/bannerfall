package de.bannerfall.chronicle;

import static org.assertj.core.api.Assertions.assertThat;

import de.bannerfall.chronicle.ChronicleFrames.Frame;
import de.bannerfall.chronicle.ChronicleFrames.Owner;
import de.bannerfall.chronicle.ChronicleRules.Entry;
import de.bannerfall.chronicle.ChronicleRules.Stored;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Which moments the chronicle tells (02-game-rules §32). */
class ChronicleRulesTest {

    private static final Instant T0 = Instant.parse("2026-11-20T08:00:00Z");

    private static final ChroniclePlayer ANNA = new ChroniclePlayer(1, "Anna", false, null, null);
    private static final ChroniclePlayer BORIS = new ChroniclePlayer(2, "Boris", false, null, null);
    private static final ChroniclePlayer LORD = new ChroniclePlayer(3, "Eckhart", true, null, null);

    private final List<Stored> events = new ArrayList<>();

    @Test
    void theFirstConquestOfTheWorldIsAlwaysTold() {
        conquest(1, null, ANNA, false, false);

        List<Entry> picked = ChronicleRules.pick(events, List.of(), false);

        assertThat(picked)
                .singleElement()
                .satisfies(e -> {
                    assertThat(e.kind()).isEqualTo(ChronicleKind.CONQUEST);
                    assertThat(e.facts().first()).isTrue();
                });
    }

    @Test
    void keepsLastVillagesAndAConquerorsFirstPlayerVillageAreTurningPoints() {
        conquest(1, null, ANNA, false, false); // the first
        conquest(1, null, ANNA, true, false); // a keep, from barbarians
        conquest(2, LORD, ANNA, false, false); // Anna's first village taken from a player
        conquest(2, LORD, ANNA, false, false); // her second: no turning point
        conquest(3, BORIS, ANNA, false, true); // Boris's last village

        List<Entry> picked = ChronicleRules.pick(events, List.of(), false);

        assertThat(picked)
                .extracting(Entry::kind)
                .containsExactly(
                        ChronicleKind.CONQUEST,
                        ChronicleKind.CONQUEST,
                        ChronicleKind.CONQUEST,
                        ChronicleKind.CONQUEST, // told with who took it from whom
                        ChronicleKind.CONQUEST);
        assertThat(picked.get(1).facts().keep()).isTrue();
        assertThat(picked.get(4).facts().eliminated()).isTrue();
    }

    @Test
    void theOtherConquestsOfADaySayWhoTookFromWhom() {
        conquest(1, null, ANNA, false, false); // the first: told on its own
        conquest(1, null, BORIS, false, false);
        conquest(1, null, ANNA, false, false);
        conquest(1, null, BORIS, false, false);
        conquest(2, null, ANNA, false, false);

        List<Entry> picked = ChronicleRules.pick(events, List.of(), false);

        assertThat(picked).hasSize(4);
        Entry single = picked.get(1);
        assertThat(single.kind()).isEqualTo(ChronicleKind.CONQUEST);
        assertThat(single.facts().to()).isEqualTo(ANNA);
        assertThat(single.facts().village()).isNotNull();
        assertThat(single.facts().first()).isNull();
        Entry haul = picked.get(2); // at the time of its last conquest
        assertThat(haul.kind()).isEqualTo(ChronicleKind.CONQUESTS);
        assertThat(haul.facts().to()).isEqualTo(BORIS);
        assertThat(haul.facts().from()).isNull();
        assertThat(haul.facts().count()).isEqualTo(2);
        assertThat(picked.get(3).kind()).isEqualTo(ChronicleKind.CONQUEST);
    }

    @Test
    void aBusyDayKeepsTheConquestsFromPlayersAndTheBiggestHauls() {
        ChroniclePlayer carla = new ChroniclePlayer(4, "Carla", false, null, null);
        ChroniclePlayer dora = new ChroniclePlayer(5, "Dora", false, null, null);
        conquest(1, null, ANNA, false, false); // the first
        conquest(1, LORD, ANNA, false, false); // her first from a player
        conquest(2, null, carla, false, false); // left out: the smallest of the barbarian ones
        conquest(2, null, BORIS, false, false);
        conquest(2, null, BORIS, false, false);
        conquest(2, null, dora, false, false);
        conquest(2, null, dora, false, false);
        conquest(2, null, dora, false, false);
        conquest(2, LORD, ANNA, false, false);

        List<Entry> dayTwo =
                ChronicleRules.pick(events, List.of(), false).stream()
                        .filter(e -> e.day() == 2)
                        .toList();

        assertThat(dayTwo).hasSize(ChronicleRules.OTHERS_PER_DAY);
        assertThat(dayTwo)
                .extracting(e -> e.facts().to())
                .containsExactly(BORIS, dora, ANNA); // in the order they happened
        assertThat(dayTwo.get(2).facts().from()).isEqualTo(LORD);
    }

    @Test
    void everyOtherMomentIsToldAsItIs() {
        event(ChronicleKind.ALLY_JOINED, 2, ChronicleFacts.empty().withLord(LORD));
        event(ChronicleKind.HELP_IGNORED, 3, ChronicleFacts.empty().withLord(LORD));
        event(ChronicleKind.WORLD_ENDED, 4, ChronicleFacts.empty().withReason("END_DATE"));

        assertThat(ChronicleRules.pick(events, List.of(), false))
                .extracting(Entry::kind)
                .containsExactly(
                        ChronicleKind.ALLY_JOINED,
                        ChronicleKind.HELP_IGNORED,
                        ChronicleKind.WORLD_ENDED);
    }

    @Test
    void aNewLeaderInPointsIsToldButNotTheFirstOneOrATie() {
        Owner anna = owner(1, null, 0);
        Owner boris = owner(2, null, 0);
        List<Frame> frames =
                List.of(
                        frame(0, points(anna, 100), points(boris, 50)), // Anna leads first
                        frame(1, points(anna, 100), points(boris, 100)), // a tie: no change
                        frame(2, points(anna, 100), points(boris, 150)), // Boris takes the lead
                        frame(3, points(anna, 90), points(boris, 160))); // he keeps it

        List<Entry> leads = ChronicleRules.leads(frames, false);

        assertThat(leads)
                .singleElement()
                .satisfies(e -> {
                    assertThat(e.day()).isEqualTo(2);
                    assertThat(e.facts().side().id()).isEqualTo(2);
                });
    }

    @Test
    void withGuildsTheLeadIsAGuildsSumOfPoints() {
        Owner anna = owner(1, 10L, 0);
        Owner carla = owner(4, 10L, 0);
        Owner boris = owner(2, null, 0);
        List<Frame> frames =
                List.of(
                        frame(0, points(boris, 150), points(anna, 100), points(carla, 0)),
                        frame(1, points(boris, 150), points(anna, 100), points(carla, 60)));

        assertThat(ChronicleRules.leads(frames, true))
                .singleElement()
                .satisfies(e -> assertThat(e.facts().side().key()).isEqualTo("GUILD:10"));
        // without guilds Boris stays ahead of each of them
        assertThat(ChronicleRules.leads(frames, false)).isEmpty();
    }

    // ---- helpers ----

    private void conquest(
            int day, ChroniclePlayer from, ChroniclePlayer to, boolean keep, boolean eliminated) {
        event(
                ChronicleKind.CONQUEST,
                day,
                ChronicleFacts.empty()
                        .withConquest(
                                new ChronicleVillage(events.size(), "V", 1, 1),
                                keep,
                                from,
                                to,
                                eliminated));
    }

    private void event(ChronicleKind kind, int day, ChronicleFacts facts) {
        long id = events.size() + 1;
        events.add(new Stored(id, T0.plus(Duration.ofHours(id)), day, kind, facts));
    }

    private static Owner owner(long id, Long guildId, long points) {
        return new Owner(id, "P" + id, false, guildId, guildId == null ? null : "G", "G", points);
    }

    private static Owner points(Owner owner, long points) {
        return new Owner(
                owner.id(),
                owner.name(),
                owner.npc(),
                owner.guildId(),
                owner.guildName(),
                owner.guildTag(),
                points);
    }

    private static Frame frame(int day, Owner... owners) {
        return new Frame(day, T0.plus(Duration.ofDays(day)), List.of(), List.of(owners));
    }
}
