package de.bannerfall.turn;

import de.bannerfall.chronicle.Chronicle;
import de.bannerfall.common.GameClock;
import de.bannerfall.common.RealTime;
import de.bannerfall.event.EventProcessor;
import de.bannerfall.event.StartupGate;
import de.bannerfall.notify.GameNotification;
import de.bannerfall.notify.PlayerConnections;
import de.bannerfall.notify.PlayerNotification;
import de.bannerfall.player.PlayerService;
import de.bannerfall.push.StorageFullCheck;
import de.bannerfall.rules.Turns;
import de.bannerfall.statistics.StatisticsService;
import de.bannerfall.victory.VictoryService;
import de.bannerfall.world.TurnPace;
import de.bannerfall.world.WorldPhase;
import de.bannerfall.world.WorldService;
import de.bannerfall.world.WorldSettings;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Runs the turns of a world in turns (02-game-rules §35.2): one day of the game's time at once,
 * from event to event, when everybody is ready, the timer has run out or the host says so.
 *
 * <p>It runs on the event worker's thread, never in the request of the last "Ready". What is kept
 * of a turn while it runs is only that it runs ({@link TurnState#running}); the events themselves
 * are done one by one. After a crash the next start therefore goes on with whatever is still
 * pending.
 */
@Component
public class TurnEngine {

    private static final Logger log = LoggerFactory.getLogger(TurnEngine.class);

    /** How long a turn waits for the requests that are being answered. */
    private static final Duration LAST_REQUESTS = Duration.ofSeconds(10);

    /** After a failure (the database is down) the next attempt waits this long. */
    private static final Duration AFTER_A_FAILURE = Duration.ofSeconds(5);

    /** An event is given up after three failures; one still there after more tries blocks all. */
    private static final int STUCK = 5;

    private final TurnStore turns;
    private final TurnLock lock;
    private final TurnMail mail;
    private final TurnSeats seats;
    private final PlayerService players;
    private final TurnSummaries summaries;
    private final EventProcessor processor;
    private final StartupGate startupGate;
    private final WorldService worldService;
    private final VictoryService victory;
    private final StorageFullCheck storage;
    private final Chronicle chronicle;
    private final StatisticsService statistics;
    private final PlayerConnections connections;
    private final ApplicationEventPublisher events;
    private final GameClock clock;
    private final Clock realTime;
    private final ZoneId zone;
    private final TransactionTemplate transaction;

    /** The host wants the turn now. In memory: after a restart he presses again. */
    private volatile boolean requested;

    /** How the timer was last set, to notice a change; null after a start. */
    private Timing timedBy;

    /** Who was told in this turn that everybody waits for them. */
    private final Set<Long> nudged = new HashSet<>();

    /** Whom the open pages list, by id; null until the first look. */
    private Set<Long> listed;

    private long pauseUntil;

    private record Timing(TurnPace pace, int minutes, List<Integer> hours) {

        static Timing of(WorldSettings world) {
            return new Timing(world.turnPace(), world.turnMinutes(), world.turnHours());
        }
    }

    TurnEngine(
            TurnStore turns,
            TurnLock lock,
            TurnMail mail,
            TurnSeats seats,
            PlayerService players,
            TurnSummaries summaries,
            EventProcessor processor,
            StartupGate startupGate,
            WorldService worldService,
            VictoryService victory,
            StorageFullCheck storage,
            Chronicle chronicle,
            StatisticsService statistics,
            PlayerConnections connections,
            ApplicationEventPublisher events,
            GameClock clock,
            @RealTime Clock realTime,
            @Value("${bannerfall.night-bonus.zone:Europe/Berlin}") String zone,
            PlatformTransactionManager transactionManager) {
        this.turns = turns;
        this.lock = lock;
        this.mail = mail;
        this.seats = seats;
        this.players = players;
        this.summaries = summaries;
        this.processor = processor;
        this.startupGate = startupGate;
        this.worldService = worldService;
        this.victory = victory;
        this.storage = storage;
        this.chronicle = chronicle;
        this.statistics = statistics;
        this.connections = connections;
        this.events = events;
        this.clock = clock;
        this.realTime = realTime;
        this.zone = ZoneId.of(zone);
        this.transaction = new TransactionTemplate(transactionManager);
    }

    /** Switched off with the event worker (tests call {@link #step}). */
    @Scheduled(fixedDelay = 200)
    void tick() {
        if (!turns.active() || System.nanoTime() - pauseUntil < 0) {
            return;
        }
        try {
            step();
        } catch (RuntimeException e) {
            log.error("The turn could not go on; next attempt in {}", AFTER_A_FAILURE, e);
            pauseUntil = System.nanoTime() + AFTER_A_FAILURE.toNanos();
        }
    }

    /**
     * Looks once whether something is to do: goes on with a turn a crash cut off, keeps the timer
     * and runs the turn if it is time.
     *
     * @return whether a turn was run
     */
    public boolean step() {
        if (!turns.active()) {
            requested = false;
            return false;
        }
        boolean ran = false;
        if (turns.current().running()) {
            log.info("Going on with turn {}", turns.current().number());
            ran = run();
        }
        if (!startupGate.isOpen() && !turns.current().running()) {
            startupGate.open();
            log.info("A world in turns: game requests are open");
        }
        if (ran) {
            return true;
        }
        if (worldService.phase() != WorldPhase.OPEN) {
            requested = false; // or a turn asked for before the end would run once it is reopened
            return false;
        }
        List<TurnSeat> players = seats.all();
        if (requested || timeIsUp() || everybodyReady(players)) {
            return run();
        }
        keepTimer();
        tellWhoCounts(players);
        nudgeTheLast(players);
        return false;
    }

    /**
     * Somebody joined, started again, was banned or let back in, or his ban ran out. Looked at here
     * instead of told by each of them, because the last one is no action at all.
     */
    private void tellWhoCounts(List<TurnSeat> players) {
        Set<Long> now = players.stream().map(TurnSeat::playerId).collect(Collectors.toSet());
        if (listed != null && !listed.equals(now)) {
            transaction.executeWithoutResult(
                    status -> seats.tell(new GameNotification.TurnChanged()));
        }
        listed = now;
    }

    /** The host: the turn runs within a moment, whoever is ready. */
    void request() {
        requested = true;
    }

    /** All that are here; with everybody away only the timer runs a turn. */
    private static boolean everybodyReady(List<TurnSeat> players) {
        List<TurnSeat> here = players.stream().filter(seat -> !seat.away()).toList();
        return !here.isEmpty() && here.stream().allMatch(TurnSeat::ready);
    }

    // ---- the timer ----

    /**
     * Asked before anything else about the timer: a deadline that passed while the server was off
     * runs one turn, also with nobody connected yet.
     */
    private boolean timeIsUp() {
        TurnState state = turns.current();
        return !state.stopped()
                && state.deadline() != null
                && !state.deadline().isAfter(realTime.instant())
                && !timingChanged();
    }

    private boolean timingChanged() {
        return timedBy != null && !timedBy.equals(Timing.of(worldService.settings()));
    }

    /**
     * Sets, stops or goes on with the timer. At a table it only runs while somebody is connected,
     * or a round would play itself out overnight; by the day it is the next of the fixed hours.
     */
    private void keepTimer() {
        WorldSettings world = worldService.settings();
        boolean changed = timingChanged();
        timedBy = Timing.of(world);
        TurnState state = changed ? turns.current().waiting(null) : turns.current();
        Instant now = realTime.instant();
        TurnState next;
        if (state.stopped()) {
            next = state.deadline() == null ? state : state.paused(now);
        } else if (world.turnPace() == TurnPace.DAILY) {
            next = state.deadline() == null ? state.withDeadline(nextHour(world, now)) : state;
        } else if (!connections.anyOpen()) {
            next = state.deadline() == null ? state : state.paused(now);
        } else {
            next =
                    state.deadline() == null
                            ? state.withDeadline(now.plus(timeLeft(state, world)))
                            : state;
        }
        if (next.equals(turns.current())) {
            return;
        }
        TurnState wanted = next;
        transaction.executeWithoutResult(status -> {
            turns.change(stored -> stored.withTimer(wanted.deadline(), wanted.timeLeft()));
            seats.tell(new GameNotification.TurnChanged());
        });
    }

    private static Duration timeLeft(TurnState state, WorldSettings world) {
        Duration whole = Duration.ofMinutes(world.turnMinutes());
        return state.timeLeft() == null || state.timeLeft().compareTo(whole) > 0
                ? whole
                : state.timeLeft();
    }

    private Instant nextHour(WorldSettings world, Instant after) {
        return Turns.nextHour(world.turnHours(), zone, after);
    }

    /**
     * The deadline of the next turn; null if the timer waits.
     *
     * @param early the turn ran before its time: by the day it stands for the one of the coming
     *     hour, so nobody who was on time finds the next one gone at noon
     */
    private Instant nextDeadline(TurnState state, Instant now, boolean early) {
        WorldSettings world = worldService.settings();
        timedBy = Timing.of(world); // it counts for these, also if they were changed just now
        if (state.stopped()) {
            return null;
        }
        if (world.turnPace() == TurnPace.DAILY) {
            Instant coming = nextHour(world, now);
            return early ? nextHour(world, coming) : coming;
        }
        return connections.anyOpen() ? now.plus(Duration.ofMinutes(world.turnMinutes())) : null;
    }

    /** Once per turn: the one player everybody else waits for. */
    private void nudgeTheLast(List<TurnSeat> players) {
        List<TurnSeat> here = players.stream().filter(seat -> !seat.away()).toList();
        List<TurnSeat> planning = here.stream().filter(seat -> !seat.ready()).toList();
        if (here.size() < 2
                || planning.size() != 1
                || !nudged.add(planning.getFirst().playerId())) {
            return;
        }
        int number = turns.current().number();
        transaction.executeWithoutResult(status ->
                events.publishEvent(
                        new PlayerNotification(
                                planning.getFirst().playerId(),
                                new GameNotification.TurnWaiting(number))));
    }

    // ---- the turn ----

    private boolean run() {
        if (!begun()) {
            log.warn("The turn waits: requests are still being answered");
            return false;
        }
        long started = System.nanoTime();
        int number = turns.current().number();
        mail.hold(seats.humanIds());
        try {
            int handled = play();
            // before anybody is let in again, or a turn the host asks for right then is lost
            requested = false;
            lock.end();
            log.info(
                    "Turn {} run: {} events in {} ms",
                    number,
                    handled,
                    (System.nanoTime() - started) / 1_000_000);
        } catch (RuntimeException e) {
            if (!turns.current().running()) {
                lock.end(); // it has not begun, nothing is half done
            }
            throw e;
        } finally {
            mail.release();
        }
        nudged.clear();
        return true;
    }

    private boolean begun() {
        try {
            return lock.begin(LAST_REQUESTS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    private int play() {
        Instant from = turns.current().gameNow();
        Instant to = from.plus(Turns.LENGTH);
        if (!turns.current().running()) {
            chronicle.dailyFrame(); // the map as the world opened, before the first turn
            transaction.executeWithoutResult(status -> {
                summaries.noteTraining(turns.current().number(), from, to);
                players.endProtectionOfAttackers(from);
                turns.change(TurnState::started);
                seats.tell(new GameNotification.TurnRuns(turns.current().number()));
            });
        }
        int handled = rounds(from) + walk(from, to);
        clock.standAt(to);
        endOfTurn(to);
        Instant now = realTime.instant();
        transaction.executeWithoutResult(status -> next(from, to, now));
        return handled;
    }

    /**
     * The lords' rounds, all at the moment everybody planned at. A round due at the end of the turn
     * is the next turn's.
     */
    private int rounds(Instant from) {
        clock.standAt(from);
        int handled = 0;
        for (int tries = 0; tries < EventProcessor.MAX_ATTEMPTS; tries++) {
            handled += processor.processRounds(from); // again: only what failed is left
        }
        return handled;
    }

    /** From event to event, the clock at each one's time. */
    private int walk(Instant from, Instant to) {
        Instant at = from;
        int handled = 0;
        int idle = 0;
        Instant before = null;
        while (true) {
            Instant due = processor.nextDue(to).orElse(null);
            if (due == null) {
                return handled;
            }
            if (due.isAfter(at)) {
                at = due;
            }
            clock.standAt(at);
            int done = processor.processDue(at);
            handled += done;
            idle = done == 0 && due.equals(before) ? idle + 1 : 0;
            before = due;
            if (idle > STUCK) {
                throw new IllegalStateException("The events due at " + due + " don't get done");
            }
        }
    }

    /**
     * What other worlds do every few minutes. One that fails must not keep the turn from ending.
     */
    private void endOfTurn(Instant to) {
        WorldSettings world = worldService.settings();
        attempt("victory check", () -> victory.check(to));
        attempt("storage check", () -> storage.checkIfOn(to));
        attempt("chronicle frame", chronicle::dailyFrame);
        attempt("statistics", () -> statistics.snapshot(statistics.today().minusDays(1)));
        if (world.turnLimit() > 0 && turns.current().number() >= world.turnLimit()) {
            attempt("end of the world", () -> victory.lastTurnOver(to));
        }
    }

    private void attempt(String what, Runnable work) {
        try {
            transaction.executeWithoutResult(status -> work.run());
        } catch (RuntimeException e) {
            log.error("Turn {}: the {} failed", turns.current().number(), what, e);
        }
    }

    private void next(Instant from, Instant to, Instant now) {
        TurnState state = turns.current();
        summaries.write(state.number(), from, to, now);
        seats.allPlanning();
        if (worldService.phase() != WorldPhase.OPEN) {
            turns.change(stored -> stored.over(to)); // WORLD_ENDED has been sent
            return;
        }
        boolean early = state.deadline() == null || state.deadline().isAfter(now);
        turns.change(stored -> stored.next(to, nextDeadline(stored, now, early)));
        seats.tell(new GameNotification.TurnDone(state.number()));
    }
}
