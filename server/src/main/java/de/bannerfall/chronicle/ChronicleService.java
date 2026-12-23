package de.bannerfall.chronicle;

import de.bannerfall.chronicle.ChronicleFrames.Frame;
import de.bannerfall.chronicle.ChronicleFrames.Owner;
import de.bannerfall.chronicle.ChronicleRules.Entry;
import de.bannerfall.chronicle.ChronicleRules.Stored;
import de.bannerfall.common.ApiException;
import de.bannerfall.common.ErrorCode;
import de.bannerfall.victory.SideKind;
import de.bannerfall.world.WorldService;
import de.bannerfall.world.WorldSettings;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reads the chronicle of an ended world (02-game-rules §32): the turning points ({@link
 * ChronicleRules}) and the replay map from the daily frames, with the end as the last frame.
 *
 * <p>An ended world doesn't change, so the story is worked out once ({@link Story}) and kept: every
 * frame names every village, and reading them all for each player who opens the end screen would
 * grow with the days and the map. A reader only gets his own marks added.
 */
@Service
public class ChronicleService {

    /** Frames in one page of the replay. */
    static final int FRAMES_PER_PAGE = 20;

    private final JdbcClient jdbc;
    private final WorldService worldService;
    private final ChronicleFrames frames;
    private final Chronicle chronicle;

    /** The story of the end it was worked out for; null before the first reader. */
    private Story kept;

    ChronicleService(
            JdbcClient jdbc,
            WorldService worldService,
            ChronicleFrames frames,
            Chronicle chronicle) {
        this.jdbc = jdbc;
        this.worldService = worldService;
        this.frames = frames;
        this.chronicle = chronicle;
    }

    /**
     * The chronicle as {@code viewerId} reads it (his moments marked), without the replay's frames
     * ({@link #frames}).
     *
     * @throws ApiException {@code 409 WORLD_NOT_ENDED} while the world runs
     */
    @Transactional(readOnly = true)
    public ChronicleDto read(long viewerId) {
        Story story = story();
        Long viewerGuild =
                jdbc.sql("select guild_id from guild_member where player_id = :player")
                        .param("player", viewerId)
                        .query(Long.class)
                        .optional()
                        .orElse(null);
        Viewer viewer = new Viewer(viewerId, viewerGuild);
        return new ChronicleDto(
                story.key().endedAt(),
                story.endDay(),
                story.key().guilds(),
                story.entries().stream().map(entry -> dto(entry, viewer)).toList(),
                new ChronicleDto.MapDto(
                        story.key().mapSize(),
                        story.villages(),
                        story.sides().stream().map(side -> dto(side, viewer)).toList(),
                        story.frames().stream().map(ChronicleDto.FrameDto::day).toList(),
                        FRAMES_PER_PAGE));
    }

    /**
     * A page of the replay's frames; empty past the last one.
     *
     * @throws ApiException {@code 409 WORLD_NOT_ENDED} while the world runs
     */
    @Transactional(readOnly = true)
    public ChronicleDto.FramesDto frames(int page) {
        Story story = story();
        long from = (long) page * FRAMES_PER_PAGE;
        if (from >= story.frames().size()) {
            return new ChronicleDto.FramesDto(page, List.of());
        }
        int first = (int) from;
        int end = Math.min(first + FRAMES_PER_PAGE, story.frames().size());
        List<ChronicleDto.FrameDto> out = new ArrayList<>(story.frames().subList(first, end));
        ChronicleDto.FrameDto start = out.getFirst();
        out.set(
                0,
                new ChronicleDto.FrameDto(start.day(), start.at(), stateAt(story.frames(), first)));
        return new ChronicleDto.FramesDto(page, out);
    }

    /** Who owned what at frame {@code index}, as pairs for every village there is then. */
    private static List<Integer> stateAt(List<ChronicleDto.FrameDto> all, int index) {
        Map<Integer, Integer> state = new TreeMap<>();
        for (ChronicleDto.FrameDto frame : all.subList(0, index + 1)) {
            List<Integer> changes = frame.changes();
            for (int i = 0; i < changes.size(); i += 2) {
                if (changes.get(i + 1) < 0) {
                    state.remove(changes.get(i));
                } else {
                    state.put(changes.get(i), changes.get(i + 1));
                }
            }
        }
        List<Integer> flat = new ArrayList<>(state.size() * 2);
        state.forEach((village, code) -> {
            flat.add(village);
            flat.add(code);
        });
        return flat;
    }

    /**
     * What a kept story was worked out from. A host can take the end back and the world ends again
     * later, with more moments and frames.
     */
    private record Key(
            Instant endedAt,
            boolean guilds,
            int mapSize,
            long events,
            long lastEvent,
            long frames,
            Instant lastFrame) {}

    /**
     * The story for every reader alike.
     *
     * @param frames each with only what changed since the one before, the first with every village
     */
    private record Story(
            Key key,
            int endDay,
            List<Entry> entries,
            List<ChronicleDto.Dot> villages,
            List<ChronicleSide> sides,
            List<ChronicleDto.FrameDto> frames) {}

    /**
     * The kept story, or a new one; the readers of the end screen wait for one, not each for his.
     */
    private synchronized Story story() {
        Instant endedAt = worldService.endedAt();
        if (endedAt == null) {
            kept = null;
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    ErrorCode.WORLD_NOT_ENDED,
                    "The chronicle opens when the world has ended");
        }
        Key key = key(endedAt);
        if (kept == null || !kept.key().equals(key)) {
            kept = work(key);
        }
        return kept;
    }

    private Key key(Instant endedAt) {
        WorldSettings world = worldService.settings();
        return jdbc.sql(
                        """
                        select (select count(*) from chronicle_event) as events,
                               (select coalesce(max(id), 0) from chronicle_event) as last_event,
                               (select count(*) from chronicle_frame) as frames,
                               (select max(at) from chronicle_frame) as last_frame
                        """)
                .query((rs, row) ->
                        new Key(
                                endedAt,
                                world.guildsEnabled(),
                                world.mapSize(),
                                rs.getLong("events"),
                                rs.getLong("last_event"),
                                rs.getLong("frames"),
                                rs.getTimestamp("last_frame") == null
                                        ? null
                                        : rs.getTimestamp("last_frame").toInstant()))
                .single();
    }

    private Story work(Key key) {
        int endDay = chronicle.dayOf(key.endedAt());
        List<Frame> all = new ArrayList<>(frames.stored());
        if (all.isEmpty() || all.getLast().day() < endDay) {
            // a world that ended before the chronicle existed, or an end without its frame: the
            // world stands still at its end, so it is that frame
            all.add(frames.now(endDay, key.endedAt()));
        }
        List<Entry> entries = ChronicleRules.pick(events(), all, key.guilds());
        return replay(key, endDay, entries, all);
    }

    private List<Stored> events() {
        return jdbc.sql("select id, at, day, kind, data from chronicle_event order by at, id")
                .query((rs, row) ->
                        new Stored(
                                rs.getLong("id"),
                                rs.getTimestamp("at").toInstant(),
                                rs.getInt("day"),
                                ChronicleKind.valueOf(rs.getString("kind")),
                                Chronicle.JSON.readValue(
                                        rs.getString("data"), ChronicleFacts.class)))
                .list();
    }

    private static ChronicleDto.Entry dto(Entry entry, Viewer viewer) {
        ChronicleFacts f = entry.facts();
        boolean mine =
                viewer.is(f.from())
                        || viewer.is(f.to())
                        || viewer.is(f.lord())
                        || viewer.is(f.player())
                        || viewer.is(f.side())
                        || viewer.is(f.other());
        return new ChronicleDto.Entry(entry.day(), entry.at(), entry.kind(), f, mine);
    }

    private static ChronicleDto.MapSide dto(ChronicleSide side, Viewer viewer) {
        return new ChronicleDto.MapSide(
                side.kind(), side.id(), side.name(), side.tag(), side.npc(), viewer.is(side));
    }

    /** The story with its replay: the villages, the sides and each frame's changes. */
    private Story replay(Key key, int endDay, List<Entry> entries, List<Frame> all) {
        Map<Long, ChronicleDto.Dot> places = new HashMap<>();
        jdbc.sql("select id, x, y, keep from village")
                .query((rs, row) ->
                        places.put(
                                rs.getLong("id"),
                                new ChronicleDto.Dot(
                                        rs.getInt("x"), rs.getInt("y"), rs.getBoolean("keep"))))
                .list();
        Map<Long, Integer> villageIndex = new LinkedHashMap<>();
        List<ChronicleDto.Dot> villages = new ArrayList<>();
        Map<String, Integer> sideIndex = new LinkedHashMap<>();
        List<ChronicleSide> sides = new ArrayList<>();
        Map<Long, Integer> state = new HashMap<>(); // village index -> code
        List<ChronicleDto.FrameDto> out = new ArrayList<>();
        for (Frame frame : all) {
            Map<Long, Owner> owners = new HashMap<>();
            frame.players().forEach(owner -> owners.put(owner.id(), owner));
            Map<Long, Integer> next = new HashMap<>();
            for (long[] pair : frame.owners()) {
                ChronicleDto.Dot dot = places.get(pair[0]);
                if (dot == null) {
                    continue; // a village deleted since: no field to draw it on
                }
                int index =
                        villageIndex.computeIfAbsent(
                                pair[0],
                                id -> {
                                    villages.add(dot);
                                    return villages.size() - 1;
                                });
                Owner owner = pair[1] == 0 ? null : owners.get(pair[1]);
                int code = 0;
                if (owner != null) {
                    ChronicleSide side = ChronicleRules.sideOf(owner, key.guilds());
                    code =
                            sideIndex.computeIfAbsent(
                                            side.key(),
                                            k -> {
                                                sides.add(side);
                                                return sides.size() - 1;
                                            })
                                    + 1;
                }
                next.put((long) index, code);
            }
            List<Integer> changes = new ArrayList<>();
            next.forEach((index, code) -> {
                if (!Objects.equals(state.get(index), code)) {
                    changes.add(index.intValue());
                    changes.add(code);
                }
            });
            state.keySet().stream()
                    .filter(index -> !next.containsKey(index) && state.get(index) != -1)
                    .forEach(index -> {
                        changes.add(index.intValue());
                        changes.add(-1);
                        next.put(index, -1);
                    });
            state.putAll(next);
            out.add(new ChronicleDto.FrameDto(frame.day(), frame.at(), sorted(changes)));
        }
        return new Story(
                key, endDay, entries, List.copyOf(villages), List.copyOf(sides), List.copyOf(out));
    }

    /** The pairs by village index, so a frame reads the same every time. */
    private static List<Integer> sorted(List<Integer> pairs) {
        List<int[]> list = new ArrayList<>();
        for (int i = 0; i < pairs.size(); i += 2) {
            list.add(new int[] {pairs.get(i), pairs.get(i + 1)});
        }
        list.sort((a, b) -> Integer.compare(a[0], b[0]));
        List<Integer> flat = new ArrayList<>(pairs.size());
        list.forEach(pair -> {
            flat.add(pair[0]);
            flat.add(pair[1]);
        });
        return flat;
    }

    /** The reader and his guild. */
    private record Viewer(long id, Long guildId) {

        boolean is(ChroniclePlayer player) {
            return player != null
                    && (player.id() == id || (guildId != null && guildId.equals(player.guildId())));
        }

        boolean is(ChronicleSide side) {
            if (side == null) {
                return false;
            }
            return side.kind() == SideKind.PLAYER
                    ? side.id() == id
                    : guildId != null && side.id() == guildId;
        }
    }
}
