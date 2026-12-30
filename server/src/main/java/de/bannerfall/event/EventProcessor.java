package de.bannerfall.event;

import de.bannerfall.blitz.WorldNights;
import de.bannerfall.common.RealTime;
import de.bannerfall.solo.WorldSleep;
import de.bannerfall.turn.TurnStore;
import de.bannerfall.world.WorldService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * The event worker (01-architecture §4.6): runs the due events strictly in {@code (dueAt, id)}
 * order, one transaction per event.
 *
 * <p>Every event runs in its own transaction that starts with the event's row lock and a status
 * check, so an event is never applied twice. If the handler throws, that transaction is rolled back
 * completely and the failure is written in a second one: the attempt is counted, and after {@value
 * #MAX_ATTEMPTS} attempts the event is FAILED. A failing event never blocks the others.
 *
 * <p>A world that has ended is frozen (02-game-rules §22): only events due at the end or before
 * still run, everything later stays pending (and runs if the host takes the end back). A solo world
 * that sleeps (12-solo-and-allies §2) and a Blitz at night (02-game-rules §33.2) are cut off the
 * same way at the moment they fell asleep; the wake moves the pending events on by the time asleep.
 *
 * <p>In a world in turns (02-game-rules §35) nothing runs by itself: {@code TurnEngine} calls
 * {@link #processRounds} and {@link #processDue} while it runs a turn.
 */
@Component
public class EventProcessor {

    private static final Logger log = LoggerFactory.getLogger(EventProcessor.class);

    /** How many events are fetched at once. */
    static final int BATCH_SIZE = 50;

    /** After this many failed attempts an event is given up (FAILED). */
    public static final int MAX_ATTEMPTS = 3;

    /**
     * How long the worker leaves an event alone after its first and after its second failure: what
     * was in the way (a lock conflict, a database that restarts) needs a moment to pass, and three
     * attempts within three ticks would all fall into it.
     */
    static final List<Duration> PAUSES = List.of(Duration.ofSeconds(1), Duration.ofSeconds(10));

    /** A tick that takes longer than this is written to the log (WARN). */
    static final Duration SLOW_TICK = Duration.ofSeconds(5);

    /** An event handled this long after its due time is written to the log (WARN). */
    static final Duration LATE_EVENT = Duration.ofMinutes(1);

    /** The MDC key for the event being handled; logback-spring.xml prints it. */
    static final String MDC_KEY = "event";

    /**
     * The kinds whose handler acts at the clock's time, not at the due time. While a Blitz still
     * catches up with the time before a night, the clock is past that night: what they start or
     * plan from it would be moved on by the night once more, and the lords would stand still for
     * hours after it. So they wait for the first moment after the night.
     */
    private static final Set<GameEventKind> ACT_NOW =
            EnumSet.of(
                    GameEventKind.NPC_THINK,
                    GameEventKind.NPC_ORDER_MARCH,
                    GameEventKind.AUTOMATION_CHECK,
                    GameEventKind.STORAGE_CHECK);

    private enum Outcome {
        DONE,
        /** Not pending or not due any more when we got to it: cancelled, handled or moved. */
        SKIPPED,
        FAILED
    }

    /** Which events a run takes. */
    private enum Part {
        ALL,
        /** A turn (02-game-rules §35.2): everything but the lords' rounds. */
        WITHOUT_ROUNDS,
        ROUNDS
    }

    /** What one run of {@link #processDue} saw, for the lag line of {@link #tick()}. */
    private static final class Run {
        /**
         * Events this run leaves alone: they failed in it, or a moment ago ({@link #PAUSES}). They
         * are still PENDING and would be fetched again and again.
         */
        final Set<Long> leftAlone = new HashSet<>();

        Instant oldestDue;

        void handled(Instant dueAt) {
            if (oldestDue == null || dueAt.isBefore(oldestDue)) {
                oldestDue = dueAt;
            }
        }
    }

    /**
     * Failed events and when {@link #tick} tries them again. In memory only: after a restart they
     * are simply tried at once.
     */
    private final Map<Long, Instant> pauses = new ConcurrentHashMap<>();

    private final TurnStore turns;
    private final GameEventRepository events;
    private final EventHandlerRegistry handlers;
    private final Clock clock;
    private final Clock realTime;
    private final StartupGate startupGate;
    private final WorldService worldService;
    private final WorldSleep worldSleep;
    private final WorldNights nights;

    /** REQUIRES_NEW: every event gets its own transaction, even if the caller has one open. */
    private final TransactionTemplate transaction;

    EventProcessor(
            GameEventRepository events,
            EventHandlerRegistry handlers,
            Clock clock,
            @RealTime Clock realTime,
            PlatformTransactionManager transactionManager,
            StartupGate startupGate,
            WorldService worldService,
            WorldSleep worldSleep,
            WorldNights nights,
            TurnStore turns) {
        this.turns = turns;
        this.events = events;
        this.nights = nights;
        this.worldSleep = worldSleep;
        this.worldService = worldService;
        this.handlers = handlers;
        this.clock = clock;
        this.realTime = realTime;
        this.startupGate = startupGate;
        this.transaction = new TransactionTemplate(transactionManager);
        this.transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /**
     * Runs every 200 ms; switched off by {@code bannerfall.events.scheduler-enabled=false}. The
     * first tick that gets through after a start has handled everything due at that moment: then
     * game requests are let in ({@link StartupGate}). Later ticks write a WARN line when they took
     * long or handled events that were due long before ({@link #SLOW_TICK}, {@link #LATE_EVENT}):
     * the only sign that a larger world is getting too much for the worker.
     */
    @Scheduled(fixedDelay = 200)
    public void tick() {
        if (turns.active()) {
            return;
        }
        try {
            // a solo world falls asleep at its heartbeat after a stop or suspend first
            worldSleep.beforeEvents();
            Instant now = clock.instant();
            long started = System.nanoTime();
            Run run = new Run();
            run.leftAlone.addAll(pausing());
            int processed = processRound(now, run);
            if (!startupGate.isOpen()) {
                startupGate.open();
                log.info(
                        "Caught up after the start ({} events): game requests are open", processed);
            } else {
                warnIfBehind(
                        processed,
                        run.oldestDue,
                        now,
                        Duration.ofNanos(System.nanoTime() - started));
            }
        } catch (RuntimeException e) {
            // For example the database is down. The next tick tries again.
            log.error("Event tick failed", e);
        }
    }

    /**
     * One round at {@code now}: a Blitz falls asleep or wakes first if it is time (02-game-rules
     * §33.2). After a stop over a night both happen here, with the events that were due before the
     * night in between.
     */
    public int processRound(Instant now) {
        return processRound(now, new Run());
    }

    /** The events still in their pause; those whose pause is over are forgotten. */
    private Set<Long> pausing() {
        Instant now = realTime.instant();
        pauses.values().removeIf(until -> !until.isAfter(now));
        return Set.copyOf(pauses.keySet());
    }

    private int processRound(Instant now, Run run) {
        int processed = 0;
        boolean changed;
        do {
            changed = nights.step();
            processed += processDue(now, run, Part.ALL);
        } while (changed);
        return processed;
    }

    /**
     * Handles all PENDING events due at {@code until} or earlier, oldest first, including events
     * that handlers schedule meanwhile and that are due as well. Tests call this directly.
     *
     * <p>An event that fails is tried at most once per call; its next attempt is the next call's
     * ({@link #tick} leaves it alone for a while, see {@link #PAUSES}).
     *
     * <p>In a world in turns the lords' rounds are left out: a round due at the end of a turn
     * belongs to the next one ({@link #processRounds}).
     *
     * @return how many events were handled successfully
     */
    public int processDue(Instant until) {
        return processDue(until, new Run(), turns.active() ? Part.WITHOUT_ROUNDS : Part.ALL);
    }

    /** {@link #processDue} for the lords' rounds of a world in turns: the first thing of a turn. */
    public int processRounds(Instant until) {
        return processDue(until, new Run(), Part.ROUNDS);
    }

    /** When the next event of a turn is due, at {@code until} or earlier; empty if none is. */
    public Optional<Instant> nextDue(Instant until) {
        return events.findNextDueWithoutRounds(until);
    }

    /** The events that came due during a downtime are not late, so the first tick skips this. */
    void warnIfBehind(int processed, Instant oldestDue, Instant now, Duration took) {
        Duration late = oldestDue == null ? Duration.ZERO : Duration.between(oldestDue, now);
        if (took.compareTo(SLOW_TICK) >= 0 || late.compareTo(LATE_EVENT) >= 0) {
            log.warn(
                    "Event tick is behind: {} events in {} ms, the oldest was {} s late",
                    processed,
                    took.toMillis(),
                    late.toSeconds());
        }
    }

    private int processDue(Instant until, Run run, Part part) {
        int processed = 0;
        while (true) {
            if (part == Part.ALL && turns.active()) {
                // an event of this call opened a world in turns: it stands still from here on
                return processed;
            }
            // Ended (§22) or asleep (12-solo-and-allies §2): nothing after that moment runs. Read
            // again for every batch: an event of this call can end the world, and the later ones,
            // which handleLocked leaves PENDING, would be fetched forever.
            Instant limit = notAfterTheFreeze(until);
            int batch = BATCH_SIZE + run.leftAlone.size();
            List<Long> due =
                    switch (part) {
                        case ALL -> events.findDueIds(limit, batch);
                        case WITHOUT_ROUNDS -> events.findDueIdsWithoutRounds(limit, batch);
                        case ROUNDS -> events.findDueRounds(limit, batch);
                    };
            List<Long> ids = due.stream().filter(id -> !run.leftAlone.contains(id)).toList();
            if (ids.isEmpty()) {
                return processed;
            }
            for (long id : ids) {
                if (part == Part.ALL && turns.active()) {
                    return processed;
                }
                switch (processOne(id, limit, run)) {
                    case DONE -> processed++;
                    case FAILED -> run.leftAlone.add(id);
                    case SKIPPED -> {}
                }
            }
        }
    }

    private Instant notAfterTheFreeze(Instant until) {
        // a Blitz that was off for longer than a day falls asleep again in this very round
        return worldService.gameTime(until);
    }

    private Outcome processOne(long id, Instant until, Run run) {
        // Every log line written while this event runs (handler, failure) shows "event=<id>".
        try (MDC.MDCCloseable _ = MDC.putCloseable(MDC_KEY, Long.toString(id))) {
            try {
                boolean handled =
                        Boolean.TRUE.equals(
                                transaction.execute(status -> handleLocked(id, until, run)));
                return handled ? Outcome.DONE : Outcome.SKIPPED;
            } catch (RuntimeException e) {
                recordFailure(id, e);
                return Outcome.FAILED;
            }
        }
    }

    /**
     * The body of the event's transaction. Locks the row first and only then looks at the status:
     * two workers (or a worker and a test) racing for the same event serialize here, and the second
     * one finds it DONE. The due time is checked again too: the id list is fetched before, and the
     * event may have been moved later meanwhile (by an earlier handler of this call or by a request
     * that committed while we waited for the lock). It must not run before its time.
     *
     * @return false if there was nothing to do: the event is gone, no longer pending or not due
     */
    private boolean handleLocked(long id, Instant until, Run run) {
        GameEvent event = events.findByIdForUpdate(id).orElse(null);
        if (event == null
                || event.getStatus() != GameEventStatus.PENDING
                || event.getDueAt().isAfter(until)) {
            return false;
        }
        // An earlier event of this call may have ended the world (§22), or it fell asleep
        // meanwhile: later ones wait.
        Instant frozenAt = worldService.frozenAt();
        if (frozenAt != null && event.getDueAt().isAfter(frozenAt)) {
            return false;
        }
        Instant now = clock.instant();
        if (ACT_NOW.contains(event.getKind()) && worldService.resting(now)) {
            event.reschedule(worldService.gameTime(now).plusMillis(1));
            return false;
        }
        long started = System.nanoTime();
        handlers.get(event.getKind()).handle(event);
        event.markDone(clock.instant());
        run.handled(event.getDueAt());
        // Debug logging (the admin switch, 08-host-console §2a): what the worker did and how long
        // it took.
        if (log.isDebugEnabled()) {
            log.debug(
                    "Event {} ({}, ref {}) due {} handled in {} ms",
                    id,
                    event.getKind(),
                    event.getRefId(),
                    event.getDueAt(),
                    (System.nanoTime() - started) / 1_000_000);
        }
        return true;
    }

    /** In a transaction of its own: the one of the failed attempt is already rolled back. */
    private void recordFailure(long id, RuntimeException cause) {
        try {
            transaction.executeWithoutResult(status -> countFailedAttempt(id, cause));
        } catch (RuntimeException e) {
            // A failure that can't be written must not stop the other events. This event stays
            // PENDING, unchanged, and is tried again by the next call.
            log.error("Event {} failed", id, cause);
            log.error("Could not record the failure of event {}", id, e);
        }
    }

    private void countFailedAttempt(long id, RuntimeException cause) {
        GameEvent event = events.findByIdForUpdate(id).orElse(null);
        if (event == null || event.getStatus() != GameEventStatus.PENDING) {
            return;
        }
        event.recordFailure(describe(cause), MAX_ATTEMPTS, clock.instant());
        if (event.getStatus() == GameEventStatus.FAILED) {
            // The stack trace once, with the final verdict.
            log.error(
                    "Event {} ({}, ref {}) given up after {} attempts",
                    id,
                    event.getKind(),
                    event.getRefId(),
                    event.getAttempts(),
                    cause);
        } else {
            log.warn(
                    "Event {} ({}, ref {}) failed, attempt {} of {}: {}",
                    id,
                    event.getKind(),
                    event.getRefId(),
                    event.getAttempts(),
                    MAX_ATTEMPTS,
                    event.getLastError());
            pauses.put(id, realTime.instant().plus(PAUSES.get(event.getAttempts() - 1)));
        }
    }

    private static String describe(RuntimeException e) {
        return e.getClass().getSimpleName() + ": " + e.getMessage();
    }
}
