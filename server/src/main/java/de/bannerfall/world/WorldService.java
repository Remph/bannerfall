package de.bannerfall.world;

import de.bannerfall.common.ApiException;
import de.bannerfall.common.ErrorCode;
import de.bannerfall.common.RandomSource;
import de.bannerfall.common.WorldDice;
import de.bannerfall.npc.NpcBalanceSettings;
import de.bannerfall.npc.NpcDifficulty;
import de.bannerfall.rules.RestHours;
import de.bannerfall.turn.TurnStore;
import de.bannerfall.village.VillageRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * The world settings, loaded once from the {@code world_settings} row and cached. Changing the row
 * (admin) must be followed by {@link #reload()}.
 */
@Service
public class WorldService {

    private static final short ROW_ID = 1;

    private final TurnStore turns;
    private final WorldSettingsRepository repository;
    private final VillageRepository villages;
    private final Clock clock;
    private final RandomSource random;

    /** The zone the hours of the night are read in, for the night bonus and the Blitz alike. */
    private final ZoneId nightZone;

    /** Loaded on first use; replaced as a whole on reload, so readers never see half an update. */
    private volatile Snapshot snapshot;

    WorldService(
            WorldSettingsRepository repository,
            VillageRepository villages,
            Clock clock,
            RandomSource random,
            @Value("${bannerfall.night-bonus.zone:Europe/Berlin}") String nightZone,
            TurnStore turns) {
        this.turns = turns;
        this.repository = repository;
        this.villages = villages;
        this.clock = clock;
        this.random = random;
        this.nightZone = ZoneId.of(nightZone);
    }

    public WorldSettings settings() {
        return snapshot().settings();
    }

    /** When the world was created. */
    public Instant startedAt() {
        return snapshot().startedAt();
    }

    /**
     * When the world's content was created, i.e. when it opened (barbarian walls count their delay
     * from here); null in the pre-game.
     */
    public Instant initializedAt() {
        return snapshot().initializedAt();
    }

    /** {@link WorldPhase#PREGAME} until the world opens; cached like the settings. */
    public WorldPhase phase() {
        return snapshot().phase();
    }

    /** When the pre-game ends, null while the host has not set a time or once the world is open. */
    public Instant opensAt() {
        return snapshot().opensAt();
    }

    /** The end date the host set (02-game-rules §22); null = none. */
    public Instant endsAt() {
        return snapshot().endsAt();
    }

    /** When the world ended (§22); null while it runs. */
    public Instant endedAt() {
        return snapshot().endedAt();
    }

    /** When the world fell asleep or was paused (12-solo-and-allies §3); null while awake. */
    public Instant asleepSince() {
        return snapshot().asleepSince();
    }

    /** Whether the host paused the world: it stays asleep until he presses play. */
    public boolean paused() {
        return snapshot().paused();
    }

    /** The host's fast forward: 1 (normal), 2 or 4. */
    public int clockSpeed() {
        return snapshot().clockSpeed();
    }

    /**
     * Where the game time stands still: when the world ended (§22) or fell asleep, the earlier of
     * the two; null while it runs.
     */
    public Instant frozenAt() {
        Snapshot s = snapshot();
        if (s.endedAt() == null) {
            return s.asleepSince();
        }
        return s.asleepSince() != null && s.asleepSince().isBefore(s.endedAt())
                ? s.asleepSince()
                : s.endedAt();
    }

    /**
     * {@code now} in game time: the moment the world ended once it has (§22) or fell asleep, so
     * nothing that is worked out from the time (resources, loyalty, recruiting, dismissing) moves
     * on in a frozen or sleeping world; otherwise {@code now} itself. A Blitz stands still from the
     * hour its night begins, also before the event worker has put it to sleep (after a stop over
     * several nights that is not a moment but a whole day of catching up).
     */
    public Instant gameTime(Instant now) {
        Instant frozenAt = frozenAt();
        if (frozenAt == null) {
            frozenAt = nextRestChange();
        }
        return frozenAt != null && frozenAt.isBefore(now) ? frozenAt : now;
    }

    /** The hours this world rests at night (02-game-rules §33.2); none outside a Blitz. */
    public RestHours restHours() {
        return settings().restHours(nightZone);
    }

    /**
     * When a Blitz falls asleep next, or wakes if it sleeps; null in every other world, without
     * nights, and while the world is not open. In the past = {@code WorldNights} has not run yet.
     */
    public Instant nextRestChange() {
        Snapshot s = snapshot();
        if (s.phase() != WorldPhase.OPEN) {
            return null;
        }
        return nextRestChange(s.settings(), s.asleepSince(), s.nightsFrom());
    }

    private Instant nextRestChange(WorldSettings world, Instant asleepSince, Instant nightsFrom) {
        if (!world.blitz() || nightsFrom == null) {
            return null;
        }
        RestHours hours = world.restHours(nightZone);
        return asleepSince == null
                ? hours.sleepsAt(nightsFrom).orElse(null)
                : hours.wakesAt(asleepSince, nightsFrom);
    }

    /**
     * Whether a Blitz takes no orders at {@code now}: it sleeps, or the night has begun and the
     * event worker puts it to sleep within a moment.
     */
    public boolean resting(Instant now) {
        Snapshot s = snapshot();
        if (!s.settings().blitz() || s.phase() != WorldPhase.OPEN) {
            return false;
        }
        Instant next = nextRestChange();
        return s.asleepSince() != null || (next != null && !next.isAfter(now));
    }

    /** The nights as the client shows them; null without any. */
    public WorldDto.RestDto rest() {
        Snapshot s = snapshot();
        RestHours hours = s.settings().restHours(nightZone);
        boolean asleep =
                s.settings().blitz() && s.phase() == WorldPhase.OPEN && s.asleepSince() != null;
        if (hours.isNone() && !asleep) {
            return null;
        }
        return new WorldDto.RestDto(
                hours.startHour(),
                hours.endHour(),
                nightZone.getId(),
                asleep ? s.asleepSince() : null,
                asleep ? nextRestChange() : null);
    }

    /** Reads the row again. Call after changing it. */
    public void reload() {
        snapshot = load();
    }

    /**
     * Locks the settings row until the end of the current transaction. Everything that places new
     * villages on the map calls this first, so two spawns at the same moment can't pick the same or
     * neighbouring fields (the spacing rule is checked against the villages that exist).
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void lockMapForPlacement() {
        repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
    }

    /**
     * For what only makes sense on the map (spawning a lord or a barbarian village by hand).
     *
     * @throws ApiException {@code 409 WORLD_NOT_OPEN} in the pre-game, {@code 409 WORLD_ENDED} once
     *     the world has ended
     */
    public void requireOpen() {
        if (phase() == WorldPhase.PREGAME) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    ErrorCode.WORLD_NOT_OPEN,
                    "The world has not opened yet; there is no map");
        }
        if (phase() == WorldPhase.ENDED) {
            throw ended();
        }
    }

    /** {@code 409 WORLD_ENDED}: the world is over and frozen (02-game-rules §22). */
    public static ApiException ended() {
        return new ApiException(
                HttpStatus.CONFLICT,
                ErrorCode.WORLD_ENDED,
                "The world has ended; nothing can be changed any more");
    }

    /**
     * The phase as stored, read under the row lock: a registration uses it to wait for an opening
     * that is just creating the world's content, so a player is never left without a village
     * between the last placement and the commit.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public WorldPhase lockedPhase() {
        return phaseOf(repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow));
    }

    /**
     * Claims the one-time creation of the world's content (initial barbarians, NPC lords): locks
     * the settings row and marks the world initialized, unless it already is. Only the first caller
     * ever gets {@code true}; if its transaction rolls back, the mark goes with it and the next
     * start tries again. The mark also ends the pre-game. The cached settings are up to date
     * afterwards: the content is created from them.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean claimInitialization(Instant now) {
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        // a save this waited for may not have reloaded them yet
        reload();
        if (row.getInitializedAt() != null) {
            return false;
        }
        if (row.getWorldSeed() != null) {
            row.setCreatedCode(codeBeforeCreation(row, now).text());
        }
        row.markInitialized(now);
        row.setNightsFrom(now);
        reloadAfterCommit();
        return true;
    }

    /**
     * Puts a world whose content does not exist yet into the pre-game (first start of a fresh
     * production server). Does nothing for a world that is open already.
     *
     * @return whether the world is in the pre-game now
     */
    @Transactional
    public boolean enterPregame() {
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        if (row.getInitializedAt() != null) {
            return false;
        }
        if (!row.isPregame()) {
            row.setPregame(true);
            reloadAfterCommit();
        }
        return true;
    }

    /** Gives a world whose content does not exist yet a random seed, unless it has one (§34). */
    @Transactional(propagation = Propagation.MANDATORY)
    public void ensureSeed() {
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        if (row.getInitializedAt() == null && row.getWorldSeed() == null) {
            drawSeed(row);
        }
    }

    private void drawSeed(WorldSettingsEntity row) {
        int half = SeedCode.SEED_BITS / 2;
        int max = (1 << half) - 1;
        row.setWorldSeed(((long) random.nextInt(0, max) << half) | random.nextInt(0, max));
    }

    /**
     * The dice of the world's seed for one purpose of the creation, e.g. "lord:3" (02-game-rules
     * §34); the free dice in a world without a seed. Reads the row, not the cache: the seed may
     * have been drawn in this very transaction.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public RandomSource dice(String purpose) {
        return dice(repository.findById(ROW_ID).orElseThrow(WorldService::missingRow), purpose);
    }

    /**
     * The dice for the first village of the next player and the barbarians around it: the first
     * player of a seed always gets the same ones, and so on. Counts the player.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public RandomSource nextPlayerDice() {
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        return dice(row, "player:" + row.placeNextPlayer());
    }

    private RandomSource dice(WorldSettingsEntity row, String purpose) {
        return row.getWorldSeed() == null ? random : WorldDice.of(row.getWorldSeed(), purpose);
    }

    /** The world's seed code (§34), null for a world without a seed. */
    @Transactional(readOnly = true)
    public String seedCode() {
        WorldSettingsEntity row = repository.findById(ROW_ID).orElseThrow(WorldService::missingRow);
        if (row.getWorldSeed() == null) {
            return null;
        }
        if (row.getCreatedCode() == null) {
            return codeBeforeCreation(row, row.getOpensAt()).text();
        }
        // The settings as they are now, except what the map was made with and the planned length
        SeedCode created = SeedCode.parse(row.getCreatedCode());
        WorldSettings then = created.settings();
        WorldSettings settings =
                row.toSettings().toBuilder()
                        .barbariansPerNewPlayer(then.barbariansPerNewPlayer())
                        .barbarianWallsEnabled(then.barbarianWallsEnabled())
                        .victoryMode(then.victoryMode())
                        .keepCount(then.keepCount())
                        .build();
        return new SeedCode(created.version(), created.seed(), settings, created.blitzMinutes())
                .text();
    }

    private static SeedCode codeBeforeCreation(WorldSettingsEntity row, Instant opensAt) {
        WorldSettings settings = row.toSettings();
        int minutes = 0;
        if (settings.blitz() && opensAt != null && row.getEndsAt() != null) {
            // whole five minutes: the opening comes a few seconds after its time
            long fives = Math.round(Duration.between(opensAt, row.getEndsAt()).toSeconds() / 300.0);
            minutes = (int) Math.max(0, fives * 5);
        }
        return new SeedCode(SeedCode.VERSION, row.getWorldSeed(), settings, minutes);
    }

    /**
     * What a pasted seed code would make of this world: its settings with the code's, for the setup
     * wizard. Changes nothing.
     *
     * @throws ApiException {@code 400 SEED_CODE_INVALID} or {@code SEED_CODE_NEWER}
     */
    @Transactional(readOnly = true)
    public SeedCodePreviewDto previewSeedCode(String pasted) {
        SeedCode code = SeedCode.parse(pasted);
        WorldSettingsEntity row = repository.findById(ROW_ID).orElseThrow(WorldService::missingRow);
        WorldSettings settings =
                code.settings().toBuilder()
                        .name(row.toSettings().name())
                        .inviteCode(row.toSettings().inviteCode())
                        .build();
        return new SeedCodePreviewDto(
                code.text(), code.sameMap(), code.blitzMinutes(), adminDto(row, settings));
    }

    /**
     * Takes over a seed code's seed and the values of its CUSTOM difficulty, which have no place in
     * the settings request; {@code null} draws a new seed instead. Only before the opening:
     * afterwards the map is there.
     */
    private void applySeedCode(WorldSettingsEntity row, SeedCode code) {
        if (phaseOf(row) != WorldPhase.PREGAME) {
            throw alreadyOpen();
        }
        if (code == null) {
            drawSeed(row);
            return;
        }
        row.setWorldSeed(code.seed());
        if (code.settings().npcCustom() != null) {
            row.setNpcCustom(code.settings().npcCustom());
        }
    }

    /**
     * Sets or clears (null) the time the pre-game ends. Only the row changes here; {@code
     * WorldOpeningService} keeps the WORLD_OPEN event in step.
     *
     * @throws ApiException {@code 409 WORLD_ALREADY_OPEN} once the world is open
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void setOpensAt(Instant opensAt) {
        WorldSettingsEntity row = lockedPregameRow();
        row.setOpensAt(opensAt);
        reloadAfterCommit();
    }

    /**
     * The host finished or skipped the guided setup: the pre-game page stops offering it.
     *
     * @throws ApiException {@code 409 WORLD_ALREADY_OPEN} once the world is open
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void markSetupDone() {
        lockedPregameRow().markSetupDone();
    }

    /** The victory state as stored, under the row lock (02-game-rules §22). */
    @Transactional(propagation = Propagation.MANDATORY)
    public VictoryState lockedVictoryState() {
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        return new VictoryState(
                phaseOf(row),
                row.getEndsAt(),
                row.getEndedAt(),
                row.getVictoryLeader(),
                row.getVictoryLeaderSince());
    }

    /** The victory state as stored, without a lock (what players see, §22). */
    @Transactional(readOnly = true)
    public VictoryState victoryState() {
        WorldSettingsEntity row = repository.findById(ROW_ID).orElseThrow(WorldService::missingRow);
        return new VictoryState(
                phaseOf(row),
                row.getEndsAt(),
                row.getEndedAt(),
                row.getVictoryLeader(),
                row.getVictoryLeaderSince());
    }

    /**
     * The victory state as stored, read under the row lock: the phase, the end date, when the world
     * ended and the side that meets the victory condition since {@code leaderSince} (null = none).
     */
    public record VictoryState(
            WorldPhase phase,
            Instant endsAt,
            Instant endedAt,
            String leader,
            Instant leaderSince) {}

    /**
     * The sleep state as stored, read under the row lock: every change of it (falling asleep, the
     * wake, pause, play, a fast-forward step) holds this lock, so they never overlap.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public ClockState lockedClockState() {
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        return new ClockState(
                phaseOf(row),
                row.toSettings().soloMode(),
                row.getAsleepSince(),
                row.isPaused(),
                row.getClockSpeed(),
                phaseOf(row) == WorldPhase.OPEN
                        ? nextRestChange(
                                row.toSettings(), row.getAsleepSince(), row.getNightsFrom())
                        : null);
    }

    /**
     * The sleep state: asleep since (null = awake), paused, the fast-forward speed, and when a
     * Blitz falls asleep or wakes next ({@link WorldService#nextRestChange()}).
     */
    public record ClockState(
            WorldPhase phase,
            boolean soloMode,
            Instant asleepSince,
            boolean paused,
            int speed,
            Instant nextRestChange) {}

    /** Asleep since {@code since} (null = awake), paused or not; under the row lock. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void setAsleep(Instant since, boolean paused) {
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        row.setAsleep(since, paused);
        reloadAfterCommit();
    }

    /**
     * A Blitz falls asleep ({@code asleep}) or wakes at {@code at}, under the row lock. Nothing
     * before that moment changes its sleep any more.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void setResting(boolean asleep, Instant at) {
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        row.setAsleep(asleep ? at : null, false);
        row.setNightsFrom(at);
        reloadAfterCommit();
    }

    /** The fast-forward speed: 1, 2 or 4. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void setClockSpeed(int speed) {
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        row.setClockSpeed(speed);
        reloadAfterCommit();
    }

    /**
     * Moves the game clocks of the settings row on by {@code by}: when the world opened, the end
     * date and the victory hold time ({@code FrozenTime} moves the other tables).
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void shiftClocks(Duration by) {
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        row.shiftClocks(by);
        reloadAfterCommit();
    }

    /** Stores the side that meets the victory condition and since when; nulls = nobody. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void setVictoryLeader(String leader, Instant since) {
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        row.setVictoryLeader(leader, since);
    }

    /**
     * Sets or clears (null) the end date. Only the row changes here; {@code WorldEndService} keeps
     * the WORLD_END event in step.
     *
     * @throws ApiException {@code 409 WORLD_ENDED} once the world has ended, {@code 400
     *     END_IN_THE_NIGHT} if a Blitz rests at that time
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void setEndsAt(Instant endsAt) {
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        if (row.getEndedAt() != null) {
            throw ended();
        }
        if (endsAt != null && endsAt.isAfter(clock.instant())) {
            requireOutsideTheNight(row.toSettings(), endsAt);
        }
        row.setEndsAt(endsAt);
        reloadAfterCommit();
    }

    /**
     * Ends the world at {@code at} (§22): from the commit on it is {@link WorldPhase#ENDED}.
     *
     * @return false if it had ended already
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean markEnded(Instant at) {
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        if (row.getEndedAt() != null) {
            return false;
        }
        row.setEndedAt(at);
        row.setVictoryLeader(null, null);
        // ended in the night (a Blitz): the end holds the game time now, and a reopened world must
        // not move its clocks on for the night a second time
        row.setAsleep(null, false);
        reloadAfterCommit();
        return true;
    }

    /**
     * Takes an end back (the host, §22): the world runs again, without an end date and with the
     * victory clock reset.
     *
     * @return false if the world had not ended
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean markReopened(Instant now) {
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        if (row.getEndedAt() == null) {
            return false;
        }
        row.setEndedAt(null);
        row.setEndsAt(null);
        row.setNightsFrom(now);
        row.setVictoryLeader(null, null);
        reloadAfterCommit();
        return true;
    }

    private WorldSettingsEntity lockedPregameRow() {
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        if (phaseOf(row) != WorldPhase.PREGAME) {
            throw alreadyOpen();
        }
        return row;
    }

    private static ApiException alreadyOpen() {
        return new ApiException(
                HttpStatus.CONFLICT,
                ErrorCode.WORLD_ALREADY_OPEN,
                "The world is open already; this only works before it opens");
    }

    private static WorldPhase phaseOf(WorldSettingsEntity row) {
        if (row.getEndedAt() != null) {
            return WorldPhase.ENDED;
        }
        return row.getInitializedAt() == null && row.isPregame()
                ? WorldPhase.PREGAME
                : WorldPhase.OPEN;
    }

    private void reloadAfterCommit() {
        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        reload();
                    }
                });
    }

    /**
     * Changes the NPC difficulty and, when given, the CUSTOM difficulty's values (admin), and
     * reloads the cached settings once the transaction has committed. {@code custom == null} keeps
     * the stored values.
     */
    @Transactional
    public void updateNpcSettings(NpcDifficulty difficulty, NpcBalanceSettings.Difficulty custom) {
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        row.setNpcDifficulty(difficulty);
        if (custom != null) {
            row.setNpcCustom(custom);
        }
        reloadAfterCommit();
    }

    /**
     * Changes the settings the admin may change and reloads the cached settings once the
     * transaction has committed. Everything that reads the settings uses the new values from the
     * next call on; running events keep their times.
     *
     * @return the settings as stored
     * @throws ApiException {@code 400 VALIDATION} if {@code buildQueueMax < buildQueueSize}, {@code
     *     marketExchangeRatio} lies between 0 and 1, or the night bonus would start and end at the
     *     same hour; {@code 400 END_IN_THE_NIGHT} if a Blitz would end inside one of its nights;
     *     {@code 400 SEED_CODE_INVALID} or {@code SEED_CODE_NEWER}
     */
    @Transactional
    public AdminWorldSettingsDto updateSettings(WorldSettingsUpdateRequest update) {
        if (update.buildQueueMax() < update.buildQueueSize()) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    ErrorCode.VALIDATION,
                    "buildQueueMax must not be below buildQueueSize");
        }
        Double exchangeRatio = update.marketExchangeRatio();
        if (exchangeRatio != null && exchangeRatio > 0 && exchangeRatio < 1) {
            // below 1 the market would hand out more than it takes
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    ErrorCode.VALIDATION,
                    "marketExchangeRatio must be 0 (off) or at least 1");
        }
        boolean seedChanges = update.seedCode() != null;
        SeedCode seedCode =
                seedChanges && !update.seedCode().isEmpty()
                        ? SeedCode.parse(update.seedCode())
                        : null;
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        // Map size, spread, barbarians, lords, mode and start level are fixed once the content
        // exists: the same
        // value is fine (a client sends the whole form), a different one is refused.
        if (phaseOf(row) != WorldPhase.PREGAME
                && (changes(update.mapSize(), row.toSettings().mapSize())
                        || (update.mapSpread() != null
                                && update.mapSpread() != row.toSettings().mapSpread())
                        || changes(
                                update.barbarianInitialCount(),
                                row.toSettings().barbarianInitialCount())
                        || changes(update.npcLordCount(), row.toSettings().npcLordCount())
                        || (update.mode() != null && update.mode() != row.toSettings().mode())
                        || (update.startLevel() != null
                                && update.startLevel() != row.toSettings().startLevel()))) {
            throw alreadyOpen();
        }
        VillageNameLanguage namesBefore = row.toSettings().villageNameLanguage();
        RestHours nightsBefore = row.toSettings().restHours(nightZone);
        row.apply(update);
        WorldSettings applied = row.toSettings();
        if (applied.nightBonusStartHour() == applied.nightBonusEndHour()) {
            // a night of no hours; the switch turns the bonus off (the transaction rolls back)
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    ErrorCode.VALIDATION,
                    "nightBonusStartHour and nightBonusEndHour must differ");
        }
        VillageNameLanguage names = row.toSettings().villageNameLanguage();
        if (names != namesBefore) {
            renameDefaultNames(namesBefore, names);
        }
        if (phaseOf(row) == WorldPhase.PREGAME) {
            row.applySetup(
                    update.mapSize(),
                    update.mapSpread(),
                    update.barbarianInitialCount(),
                    update.npcLordCount(),
                    update.mode(),
                    update.startLevel());
        }
        checkBlitz(row);
        checkTurns(row);
        if (seedChanges) {
            applySeedCode(row, seedCode);
        }
        if (phaseOf(row) == WorldPhase.OPEN
                && !row.toSettings().restHours(nightZone).equals(nightsBefore)) {
            // new hours count from now on: a night already played or slept is not made up
            row.setNightsFrom(clock.instant());
        }
        reloadAfterCommit();
        return adminDto(row);
    }

    /** What a Blitz must keep (02-game-rules §33): no solo world, no end inside a night. */
    private void checkBlitz(WorldSettingsEntity row) {
        WorldSettings world = row.toSettings();
        if (world.blitz() && world.soloMode()) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    ErrorCode.VALIDATION,
                    "A Blitz can't be a solo world: it has its own nights");
        }
        if (row.getEndsAt() != null && row.getEndedAt() == null) {
            requireOutsideTheNight(world, row.getEndsAt());
        }
    }

    /** What a world in turns must keep (02-game-rules §35): no solo world, an end still ahead. */
    private void checkTurns(WorldSettingsEntity row) {
        WorldSettings world = row.toSettings();
        if (!world.turns()) {
            return;
        }
        if (world.soloMode()) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    ErrorCode.VALIDATION,
                    "A world in turns can't be a solo world: it stands still anyway");
        }
        if (phaseOf(row) == WorldPhase.OPEN
                && world.turnLimit() > 0
                && world.turnLimit() < turns.current().number()) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    ErrorCode.TURN_LIMIT_PASSED,
                    "The world has already played more turns than that");
        }
        // a date set before the mode was picked
        if (row.getEndsAt() != null && row.getEndedAt() == null) {
            row.setEndsAt(null);
        }
    }

    /**
     * Changes how the turns are timed (the host, while they are played); null keeps a value.
     *
     * @throws ApiException {@code 409 TURN_LIMIT_PASSED} for a limit below the turn being planned
     */
    @Transactional
    public void updateTurnPace(TurnPace pace, Integer minutes, List<Integer> hours, Integer limit) {
        WorldSettingsEntity row =
                repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow);
        row.setTurnPace(pace, minutes, hours, limit);
        checkTurns(row);
        reloadAfterCommit();
    }

    /** The turns go on without an end (an end taken back after the last turn). */
    @Transactional(propagation = Propagation.MANDATORY)
    public void liftTurnLimit() {
        repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow).liftTurnLimit();
        reloadAfterCommit();
    }

    private void requireOutsideTheNight(WorldSettings world, Instant endsAt) {
        if (world.restHours(nightZone).inside(endsAt)) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    ErrorCode.END_IN_THE_NIGHT,
                    "The world rests at that time; it can't end inside a night");
        }
    }

    /**
     * Another language for the names the game gives villages (02-game-rules §2): the villages that
     * still carry a default name of the old language get the new one, once. Names players gave
     * stay.
     */
    private void renameDefaultNames(VillageNameLanguage from, VillageNameLanguage to) {
        villages.renameDefaultNames(
                from.prefix(),
                from.suffix(),
                from.likePattern(),
                to.prefix(),
                to.suffix(),
                VillageNameLanguage.MAX_NAME_LENGTH);
    }

    /** All settings for the admin page. */
    @Transactional(readOnly = true)
    public AdminWorldSettingsDto adminSettings() {
        return adminDto(repository.findById(ROW_ID).orElseThrow(WorldService::missingRow));
    }

    /**
     * {@link #adminSettings} under the row lock: what a change starts from. Without the lock the
     * audit log would show what somebody else changed meanwhile as part of this change.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public AdminWorldSettingsDto lockedAdminSettings() {
        return adminDto(repository.findWithLockById(ROW_ID).orElseThrow(WorldService::missingRow));
    }

    private AdminWorldSettingsDto adminDto(WorldSettingsEntity row) {
        return adminDto(row, row.toSettings());
    }

    private AdminWorldSettingsDto adminDto(WorldSettingsEntity row, WorldSettings settings) {
        return AdminWorldSettingsDto.of(
                settings,
                nightZone.getId(),
                phaseOf(row),
                row.isSetupDone(),
                row.getOpensAt(),
                row.getEndsAt(),
                row.getEndedAt());
    }

    private static boolean changes(Integer given, int stored) {
        return given != null && given != stored;
    }

    /** The CUSTOM difficulty's stored values, null until the admin first picked CUSTOM. */
    @Transactional(readOnly = true)
    public NpcBalanceSettings.Difficulty storedNpcCustom() {
        return repository.findById(ROW_ID).orElseThrow(WorldService::missingRow).getNpcCustom();
    }

    private Snapshot snapshot() {
        Snapshot current = snapshot;
        if (current == null) {
            // Two threads may both load here; harmless, they read the same row.
            current = load();
            snapshot = current;
        }
        return current;
    }

    private Snapshot load() {
        WorldSettingsEntity row = repository.findById(ROW_ID).orElseThrow(WorldService::missingRow);
        return new Snapshot(
                row.toSettings(),
                row.getStartedAt(),
                row.getInitializedAt(),
                phaseOf(row),
                phaseOf(row) == WorldPhase.PREGAME ? row.getOpensAt() : null,
                row.getEndsAt(),
                row.getEndedAt(),
                row.getAsleepSince(),
                row.isPaused(),
                row.getClockSpeed(),
                row.getNightsFrom());
    }

    private static IllegalStateException missingRow() {
        return new IllegalStateException("world_settings row is missing (seeded by migration V2)");
    }

    private record Snapshot(
            WorldSettings settings,
            Instant startedAt,
            Instant initializedAt,
            WorldPhase phase,
            Instant opensAt,
            Instant endsAt,
            Instant endedAt,
            Instant asleepSince,
            boolean paused,
            int clockSpeed,
            Instant nightsFrom) {}
}
