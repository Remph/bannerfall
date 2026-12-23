package de.bannerfall.turn;

import de.bannerfall.common.ErrorCode;
import de.bannerfall.common.NotFoundException;
import de.bannerfall.gamedata.UnitType;
import de.bannerfall.notify.GameNotification;
import de.bannerfall.report.ReportService;
import de.bannerfall.rules.RecruitRules;
import de.bannerfall.turn.TurnSummaryDto.Built;
import de.bannerfall.turn.TurnSummaryDto.Coming;
import de.bannerfall.turn.TurnSummaryDto.Place;
import de.bannerfall.turn.TurnSummaryDto.Researched;
import de.bannerfall.turn.TurnSummaryDto.Trained;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * What a turn brought each player (02-game-rules §35.4): put together when it is over from what
 * {@link TurnMail} held back and from what makes no notification at all, and kept for the whole
 * round.
 */
@Service
public class TurnSummaries {

    /** As stored: the reports are only ids, the player may read or delete them later. */
    private record Stored(
            List<Long> reports,
            List<Built> builds,
            List<Trained> trained,
            List<Researched> research,
            List<Coming> coming,
            List<GameNotification> events) {}

    private final JdbcClient jdbc;
    private final ReportService reports;
    private final JsonMapper json;

    TurnSummaries(JdbcClient jdbc, ReportService reports, JsonMapper json) {
        this.jdbc = jdbc;
        this.reports = reports;
        this.json = json;
    }

    /**
     * Notes the units the humans' villages will have trained at the end of the turn. Known before:
     * everything that can be ordered is, and a finished order leaves no trace. A village lost on
     * the way takes its last units with it, as the report tells.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    void noteTraining(int turn, Instant from, Instant to) {
        record Order(long playerId, Place village, UnitType unit, int count) {}
        record Key(long playerId, long villageId) {}
        List<Order> orders =
                jdbc.sql(
                                """
                                select p.id as player_id, v.id, v.name, v.x, v.y, o.unit, o.count,
                                       o.seconds_per_unit, o.start_at
                                from recruit_order o
                                join village v on v.id = o.village_id
                                join player p on p.id = v.player_id
                                where not p.npc order by v.id, o.id
                                """)
                        .query((rs, row) -> {
                            Instant start = rs.getTimestamp("start_at").toInstant();
                            long seconds = rs.getLong("seconds_per_unit");
                            int count = rs.getInt("count");
                            return new Order(
                                    rs.getLong("player_id"),
                                    place(rs),
                                    UnitType.valueOf(rs.getString("unit")),
                                    RecruitRules.finishedBy(start, seconds, count, to)
                                            - RecruitRules.finishedBy(start, seconds, count, from));
                        })
                        .list();
        Map<Long, Map<UnitType, Integer>> byVillage = new TreeMap<>();
        Map<Long, Order> villages = new TreeMap<>();
        for (Order order : orders) {
            if (order.count() > 0) {
                villages.putIfAbsent(order.village().id(), order);
                byVillage
                        .computeIfAbsent(order.village().id(), id -> new EnumMap<>(UnitType.class))
                        .merge(order.unit(), order.count(), Integer::sum);
            }
        }
        byVillage.forEach((villageId, units) -> {
            Order any = villages.get(villageId);
            units.forEach((unit, count) ->
                    jdbc.sql(
                                    """
                                    insert into turn_note (turn, player_id, kind, data)
                                    values (:turn, :player, 'TRAINED', cast(:data as jsonb))
                                    """)
                            .param("turn", turn)
                            .param("player", any.playerId())
                            .param(
                                    "data",
                                    json.writeValueAsString(
                                            new Trained(any.village(), unit, count)))
                            .update());
        });
    }

    /** The turn is over: a summary for every human in the game, and the notes go. */
    @Transactional(propagation = Propagation.MANDATORY)
    void write(int turn, Instant from, Instant to, Instant playedAt) {
        List<Long> humans =
                jdbc.sql(
                                """
                                select p.id from player p where not p.npc
                                and (p.village_count > 0
                                     or exists (select 1 from turn_note n where n.player_id = p.id))
                                order by p.id
                                """)
                        .query(Long.class)
                        .list();
        for (long playerId : humans) {
            jdbc.sql(
                            """
                            insert into turn_summary
                                (player_id, turn, game_from, game_to, played_at, data)
                            values (:player, :turn, :from, :to, :at, cast(:data as jsonb))
                            on conflict (player_id, turn) do nothing
                            """)
                    .param("player", playerId)
                    .param("turn", turn)
                    .param("from", Timestamp.from(from))
                    .param("to", Timestamp.from(to))
                    .param("at", Timestamp.from(playedAt))
                    .param("data", json.writeValueAsString(stored(playerId, from, to)))
                    .update();
        }
        jdbc.sql("delete from turn_note").update();
    }

    private Stored stored(long playerId, Instant from, Instant to) {
        List<Long> reportIds = new ArrayList<>();
        List<GameNotification.BuildComplete> built = new ArrayList<>();
        List<GameNotification> events = new ArrayList<>();
        for (GameNotification event : notes(playerId, "EVENT", GameNotification.class)) {
            switch (event) {
                case GameNotification.ReportCreated report -> reportIds.add(report.reportId());
                case GameNotification.BuildComplete done -> built.add(done);
                default -> events.add(event);
            }
        }
        Map<Long, Place> places = places(built);
        return new Stored(
                reportIds,
                built.stream()
                        .filter(done -> places.containsKey(done.villageId()))
                        .map(done ->
                                new Built(
                                        places.get(done.villageId()),
                                        done.building(),
                                        done.level(),
                                        done.demolished()))
                        .toList(),
                notes(playerId, "TRAINED", Trained.class),
                research(playerId, from, to),
                coming(playerId),
                events);
    }

    private <T> List<T> notes(long playerId, String kind, Class<T> type) {
        return jdbc
                .sql(
                        "select data from turn_note where player_id = :player and kind = :kind"
                                + " order by id")
                .param("player", playerId)
                .param("kind", kind)
                .query(String.class)
                .list()
                .stream()
                .map(data -> json.readValue(data, type))
                .toList();
    }

    private Map<Long, Place> places(List<GameNotification.BuildComplete> built) {
        Map<Long, Place> places = new TreeMap<>();
        if (!built.isEmpty()) {
            jdbc.sql("select id, name, x, y from village where id in (:ids)")
                    .param(
                            "ids",
                            built.stream()
                                    .map(GameNotification.BuildComplete::villageId)
                                    .distinct()
                                    .toList())
                    .query((rs, row) -> place(rs))
                    .list()
                    .forEach(place -> places.put(place.id(), place));
        }
        return places;
    }

    private List<Researched> research(long playerId, Instant from, Instant to) {
        return jdbc.sql(
                        """
                        select unit, level from research_order
                        where player_id = :player and end_at > :from and end_at <= :to
                        order by end_at, id
                        """)
                .param("player", playerId)
                .param("from", Timestamp.from(from))
                .param("to", Timestamp.from(to))
                .query((rs, row) ->
                        new Researched(UnitType.valueOf(rs.getString("unit")), rs.getInt("level")))
                .list();
    }

    private List<Coming> coming(long playerId) {
        return jdbc.sql(
                        """
                        select v.id, v.name, v.x, v.y,
                               count(*) filter (where m.kind = 'ATTACK') as attacks,
                               min(m.arrive_at) filter (where m.kind = 'ATTACK') as attack_at,
                               count(*) filter (where m.kind = 'SUPPORT') as supports,
                               min(m.arrive_at) filter (where m.kind = 'SUPPORT') as support_at,
                               count(*) filter (where m.kind = 'RETURN') as returns,
                               min(m.arrive_at) filter (where m.kind = 'RETURN') as return_at
                        from movement m join village v on v.id = m.target_village_id
                        where v.player_id = :player
                        group by v.id order by attack_at nulls last, v.id
                        """)
                .param("player", playerId)
                .query((rs, row) ->
                        new Coming(
                                place(rs),
                                rs.getInt("attacks"),
                                instant(rs.getTimestamp("attack_at")),
                                rs.getInt("supports"),
                                instant(rs.getTimestamp("support_at")),
                                rs.getInt("returns"),
                                instant(rs.getTimestamp("return_at"))))
                .list();
    }

    /**
     * The summary of {@code turn}, or of the last one the player took part in (null).
     *
     * @throws NotFoundException {@code TURN_SUMMARY_NOT_FOUND} if there is none
     */
    @Transactional(readOnly = true)
    public TurnSummaryDto summary(long playerId, Integer turn) {
        record Row(int turn, Instant from, Instant to, Instant playedAt, String data) {}
        Row row =
                jdbc.sql(
                                """
                                select * from turn_summary
                                where player_id = :player and turn = coalesce(cast(:turn as integer),
                                    (select max(turn) from turn_summary where player_id = :player))
                                """)
                        .param("player", playerId)
                        .param("turn", turn)
                        .query((rs, n) ->
                                new Row(
                                        rs.getInt("turn"),
                                        rs.getTimestamp("game_from").toInstant(),
                                        rs.getTimestamp("game_to").toInstant(),
                                        rs.getTimestamp("played_at").toInstant(),
                                        rs.getString("data")))
                        .optional()
                        .orElseThrow(() -> new NotFoundException(ErrorCode.TURN_SUMMARY_NOT_FOUND));
        Stored stored = json.readValue(row.data(), Stored.class);
        return new TurnSummaryDto(
                row.turn(),
                row.from(),
                row.to(),
                row.playedAt(),
                reports.items(playerId, stored.reports()),
                stored.builds(),
                stored.trained(),
                stored.research(),
                stored.coming(),
                stored.events());
    }

    private static Place place(ResultSet rs) throws SQLException {
        return new Place(rs.getLong("id"), rs.getString("name"), rs.getInt("x"), rs.getInt("y"));
    }

    private static Instant instant(Timestamp at) {
        return at == null ? null : at.toInstant();
    }
}
