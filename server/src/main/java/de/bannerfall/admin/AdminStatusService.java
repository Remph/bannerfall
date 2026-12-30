package de.bannerfall.admin;

import de.bannerfall.abuse.AbuseService;
import de.bannerfall.abuse.InvariantCheck;
import de.bannerfall.admin.AdminStatusDto.AbuseStatusDto;
import de.bannerfall.admin.AdminStatusDto.EventQueueDto;
import de.bannerfall.admin.AdminStatusDto.PushStatusDto;
import de.bannerfall.admin.AdminStatusDto.WorldStateDto;
import de.bannerfall.common.AppVersion;
import de.bannerfall.common.RealTime;
import de.bannerfall.push.PushSettings;
import de.bannerfall.turn.TurnService;
import de.bannerfall.world.WorldDto;
import de.bannerfall.world.WorldService;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/** The status screen of the host console (08-host-console §2). */
@Service
class AdminStatusService {

    private static final Logger log = LoggerFactory.getLogger(AdminStatusService.class);

    /**
     * How long the database has for a {@code select 1}. The pool alone would wait 30 s for a
     * connection before it says that there is none.
     */
    private static final int PATIENCE_SECONDS = 5;

    private final JdbcClient jdbc;
    private final Clock clock;
    private final Clock gameClock;
    private final String version;
    private final boolean cheatsEnabled;
    private final Instant startedAt;
    private final AbuseService abuseService;
    private final InvariantCheck invariants;
    private final PushSettings pushSettings;
    private final DebugLogging debugLogging;
    private final WorldService worldService;
    private final TurnService turnService;

    AdminStatusService(
            JdbcClient jdbc,
            @RealTime Clock clock,
            Clock gameClock,
            AppVersion appVersion,
            @Value("${bannerfall.cheats.enabled:false}") boolean cheatsEnabled,
            AbuseService abuseService,
            InvariantCheck invariants,
            PushSettings pushSettings,
            DebugLogging debugLogging,
            WorldService worldService,
            TurnService turnService) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.gameClock = gameClock;
        this.version = appVersion.get();
        this.cheatsEnabled = cheatsEnabled;
        this.startedAt = clock.instant();
        this.abuseService = abuseService;
        this.invariants = invariants;
        this.pushSettings = pushSettings;
        this.debugLogging = debugLogging;
        this.worldService = worldService;
        this.turnService = turnService;
    }

    /** No transaction: a database that is down must still give an answer (with zeros). */
    AdminStatusDto status() {
        Instant now = clock.instant();
        long uptime = Math.max(0, Duration.between(startedAt, now).toSeconds());
        if (!databaseAnswers()) {
            return withoutDatabase(now, uptime);
        }
        try {
            return new AdminStatusDto(
                    version,
                    now,
                    uptime,
                    true,
                    count(
                            "select count(*) from player p join account a on a.id = p.account_id"
                                    + " where not a.disabled"),
                    count("select count(*) from village"),
                    count("select count(*) from village where player_id is null"),
                    count("select count(*) from player where npc and village_count > 0"),
                    world(),
                    events(gameClock.instant()),
                    cheatsEnabled,
                    abuse(now),
                    new PushStatusDto(
                            pushSettings.enabled(),
                            count("select count(*) from push_subscription"),
                            count("select count(distinct player_id) from push_subscription")),
                    debugLogging.enabled());
        } catch (DataAccessException e) {
            log.warn("Status: the database doesn't answer: {}", e.getMessage());
            return withoutDatabase(now, uptime);
        }
    }

    private boolean databaseAnswers() {
        CompletableFuture<Boolean> answer = new CompletableFuture<>();
        Thread.startVirtualThread(() -> {
            try {
                jdbc.sql("select 1").query(Integer.class).single();
                answer.complete(true);
            } catch (RuntimeException e) {
                log.warn("Status: the database doesn't answer: {}", e.getMessage());
                answer.complete(false);
            }
        });
        return answer.completeOnTimeout(false, PATIENCE_SECONDS, TimeUnit.SECONDS).join();
    }

    private AdminStatusDto withoutDatabase(Instant now, long uptime) {
        return new AdminStatusDto(
                version,
                now,
                uptime,
                false,
                0,
                0,
                0,
                0,
                world(),
                new EventQueueDto(0, null, 0, 0),
                cheatsEnabled,
                new AbuseStatusDto(0, 0, 0, invariants.last()),
                new PushStatusDto(pushSettings.enabled(), 0, 0),
                debugLogging.enabled());
    }

    /** From the caches, so it is there without the database too. */
    private WorldStateDto world() {
        WorldDto.RestDto rest = worldService.rest();
        return new WorldStateDto(
                worldService.phase(),
                worldService.settings().mode(),
                rest == null ? null : rest.until(),
                turnService.info());
    }

    private AbuseStatusDto abuse(Instant now) {
        Timestamp dayAgo = Timestamp.from(now.minus(Duration.ofDays(1)));
        return new AbuseStatusDto(
                jdbc.sql("select count(*) from account where banned_until > ?")
                        .param(Timestamp.from(now))
                        .query(Long.class)
                        .single(),
                jdbc.sql("select count(distinct account_id) from abuse_event where at >= ?")
                        .param(dayAgo)
                        .query(Long.class)
                        .single(),
                abuseService.autoLocksLastDay(),
                invariants.last());
    }

    private EventQueueDto events(Instant now) {
        return jdbc.sql(
                        """
                        select count(*) filter (where status = 'PENDING') as pending,
                               min(due_at) filter (where status = 'PENDING') as next_due,
                               count(*) filter (where status = 'FAILED') as failed
                        from game_event where status in ('PENDING', 'FAILED')
                        """)
                .query((rs, row) -> {
                    Timestamp next = rs.getTimestamp("next_due");
                    Instant nextDue = next == null ? null : next.toInstant();
                    long lag =
                            nextDue == null || !nextDue.isBefore(now)
                                    ? 0
                                    : Duration.between(nextDue, now).toSeconds();
                    return new EventQueueDto(
                            rs.getLong("pending"), nextDue, lag, rs.getLong("failed"));
                })
                .single();
    }

    private long count(String sql) {
        return jdbc.sql(sql).query(Long.class).single();
    }
}
