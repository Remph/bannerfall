package de.bannerfall.chronicle;

import de.bannerfall.chronicle.ChronicleFrames.Frame;
import de.bannerfall.chronicle.ChronicleFrames.Owner;
import de.bannerfall.victory.SideKind;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeMap;

/**
 * Which moments the chronicle tells (02-game-rules §32): the turning points a player remembers, not
 * every report. Pure, so the rule is tested without a world.
 *
 * <ul>
 *   <li>Always: guilds of humans founded and gone, enemy guilds marked, allies joining and leaving,
 *       attacks ordered, help requests answered or ignored, the court, the victory clock, the end.
 *   <li>A conquest when it is the world's first, takes a banner keep, takes a player's last
 *       village, or is the conqueror's first village taken from another player.
 *   <li>Of a day's other conquests up to {@link #OTHERS_PER_DAY} lines, each with who took what
 *       from whom: a single one as it is, several by one conqueror from one owner as one line.
 *       Conquests from players and the bigger hauls go first; the rest of a busy day is left out.
 *   <li>A new leader in points (by side: a guild while guilds are on), from the daily frames.
 * </ul>
 */
final class ChronicleRules {

    private ChronicleRules() {}

    /** How many lines a day's other conquests get at most. */
    static final int OTHERS_PER_DAY = 3;

    /** A stored moment. */
    record Stored(long id, Instant at, int day, ChronicleKind kind, ChronicleFacts facts) {}

    /** A moment the chronicle tells. */
    record Entry(int day, Instant at, ChronicleKind kind, ChronicleFacts facts) {}

    /** The turning points of {@code events} and {@code frames}, in the order they happened. */
    static List<Entry> pick(List<Stored> events, List<Frame> frames, boolean guilds) {
        List<Entry> picked = new ArrayList<>();
        Map<Integer, List<Stored>> quiet = new TreeMap<>();
        Set<Long> conquered = new HashSet<>(); // conquerors who took a player's village already
        boolean firstSeen = false;
        List<Stored> ordered =
                events.stream()
                        .sorted(Comparator.comparing(Stored::at).thenComparingLong(Stored::id))
                        .toList();
        for (Stored event : ordered) {
            if (event.kind() != ChronicleKind.CONQUEST) {
                picked.add(new Entry(event.day(), event.at(), event.kind(), event.facts()));
                continue;
            }
            ChronicleFacts facts = event.facts();
            boolean first = !firstSeen;
            firstSeen = true;
            boolean fromPlayer = facts.from() != null;
            boolean firstOfConqueror =
                    fromPlayer && facts.to() != null && conquered.add(facts.to().id());
            if (first
                    || Boolean.TRUE.equals(facts.keep())
                    || Boolean.TRUE.equals(facts.eliminated())
                    || firstOfConqueror) {
                picked.add(
                        new Entry(
                                event.day(),
                                event.at(),
                                ChronicleKind.CONQUEST,
                                first ? facts.withFirst() : facts));
            } else {
                quiet.computeIfAbsent(event.day(), d -> new ArrayList<>()).add(event);
            }
        }
        quiet.values().forEach(list -> picked.addAll(others(list)));
        picked.addAll(leads(frames, guilds));
        picked.sort(
                Comparator.comparingInt(Entry::day)
                        .thenComparing(Entry::at)
                        .thenComparing(e -> e.kind() == ChronicleKind.WORLD_ENDED ? 1 : 0));
        return picked;
    }

    /** Who took from whom; {@code from} is null for the barbarians. */
    private record Haul(Long to, Long from) {}

    /** The lines of one day's other conquests, each at the time of its last conquest. */
    private static List<Entry> others(List<Stored> ofDay) {
        Map<Haul, List<Stored>> hauls = new LinkedHashMap<>();
        for (Stored event : ofDay) {
            ChroniclePlayer to = event.facts().to();
            ChroniclePlayer from = event.facts().from();
            hauls.computeIfAbsent(
                            new Haul(to == null ? null : to.id(), from == null ? null : from.id()),
                            h -> new ArrayList<>())
                    .add(event);
        }
        return hauls.entrySet().stream()
                .sorted(
                        Comparator.comparing((Map.Entry<Haul, List<Stored>> haul) ->
                                        haul.getKey().from() == null)
                                .thenComparing(haul -> -haul.getValue().size()))
                .limit(OTHERS_PER_DAY)
                .map(haul -> line(haul.getValue()))
                .toList();
    }

    private static Entry line(List<Stored> haul) {
        Stored last = haul.getLast();
        return haul.size() == 1
                ? new Entry(last.day(), last.at(), ChronicleKind.CONQUEST, last.facts())
                : new Entry(
                        last.day(),
                        last.at(),
                        ChronicleKind.CONQUESTS,
                        ChronicleFacts.empty()
                                .withCount(last.facts().from(), last.facts().to(), haul.size()));
    }

    /** A line each time another side leads in points at a frame (none for the first leader). */
    static List<Entry> leads(List<Frame> frames, boolean guilds) {
        List<Entry> leads = new ArrayList<>();
        String leader = null;
        for (Frame frame : frames.stream().sorted(Comparator.comparingInt(Frame::day)).toList()) {
            Map<String, Long> points = new LinkedHashMap<>();
            Map<String, ChronicleSide> sides = new LinkedHashMap<>();
            for (Owner owner : frame.players()) {
                ChronicleSide side = sideOf(owner, guilds);
                points.merge(side.key(), owner.points(), Long::sum);
                sides.putIfAbsent(side.key(), side);
            }
            long top = points.values().stream().mapToLong(Long::longValue).max().orElse(0);
            List<String> atTop =
                    points.entrySet().stream()
                            .filter(e -> e.getValue() == top)
                            .map(Map.Entry::getKey)
                            .toList();
            if (top == 0 || atTop.size() != 1) {
                continue; // nobody, or a tie: the lead stays where it was
            }
            String now = atTop.getFirst();
            if (leader != null && !Objects.equals(leader, now)) {
                leads.add(
                        new Entry(
                                frame.day(),
                                frame.at(),
                                ChronicleKind.LEAD,
                                ChronicleFacts.empty().withSide(sides.get(now))));
            }
            leader = now;
        }
        return leads;
    }

    /** The side a player belongs to in a frame: his guild while guilds are on, else himself. */
    static ChronicleSide sideOf(Owner owner, boolean guilds) {
        if (guilds && owner.guildId() != null) {
            return ChronicleSide.guild(owner.guildId(), owner.guildName(), owner.guildTag());
        }
        return new ChronicleSide(
                SideKind.PLAYER, owner.id(), owner.name(), null, owner.npc(), null);
    }
}
