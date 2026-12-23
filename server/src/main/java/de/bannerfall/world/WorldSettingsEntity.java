package de.bannerfall.world;

import de.bannerfall.npc.NpcBalanceSettings;
import de.bannerfall.npc.NpcDifficulty;
import de.bannerfall.npc.NpcDifficultyConverter;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * The single row of {@code world_settings}. Game code never reads it directly: {@link WorldService}
 * turns it into the immutable {@link WorldSettings} record and caches that.
 */
@Entity
@Table(name = "world_settings")
public class WorldSettingsEntity {

    /** Always 1 (check constraint). */
    @Id private short id;

    private String name;
    private double speed;
    private double unitSpeed;
    private int mapSize;

    /** How far apart the sides start (02-game-rules §2); pre-game only like the map size. */
    @Enumerated(EnumType.STRING)
    private MapSpread mapSpread;

    private int startResources;
    private double luckRange;
    private int beginnerProtectionHours;
    private int nobleMaxDistance;
    private double loyaltyRegenPerHour;
    private int buildQueueSize;
    private int buildQueueMax;
    private int recruitQueueSize;
    private int cancelWindowSeconds;
    private int barbarianInitialCount;
    private int barbariansPerNewPlayer;
    private boolean barbarianGrowthEnabled;
    private double tradeMaxRatio;
    private String inviteCode;
    private int npcLordCount;

    @Enumerated(EnumType.STRING)
    private NpcDifficulty npcDifficulty;

    private int npcThinkMinutes;

    /** Guilds can be created, invited to and joined. */
    private boolean guildsEnabled;

    private int guildMaxMembers;

    /** Guild mates start next to each other at the opening and on a respawn. */
    private boolean guildStartTogether;

    /** Guilds can raise a guild banner. */
    private boolean guildBannersEnabled;

    /** NPC lords form guilds (09-npc-lords §13). */
    private boolean npcGuildsEnabled;

    private int npcGuildMaxMembers;

    /** Barbarian walls (02-game-rules §11): see {@code Barbarians}. */
    private boolean barbarianWallsEnabled;

    private int barbarianWallStartDays;
    private int barbarianWallMaxLevel;
    private boolean barbarianWallsRebuild;

    /** Unit levels (02-game-rules §5.4). */
    private boolean unitLevelsEnabled;

    /** The paladin (02-game-rules §5.5). */
    private int paladinVillagesPerSlot;

    private int paladinMaxSlots;

    /** Banners (02-game-rules §21.9). */
    private boolean bannersEnabled;

    private double bannerDropFactor;

    /** The defenders' thieves can take an attack's paladin standard (§21.18). */
    private boolean standardTheftEnabled;

    /** NPC lords use banners and standards (09-npc-lords §14). */
    private boolean npcBannersEnabled;

    /** NPC lords learn from the attacks on them and human wins (09-npc-lords §15). */
    private boolean npcLearningEnabled;

    /** NPC lords ship what would overflow to their own villages (09-npc-lords §5.5). */
    private boolean npcShipmentsEnabled;

    /** Trading with the market (02-game-rules §12.1); 0 = off. */
    private double marketExchangeRatio;

    /** How the world is won (02-game-rules §22). */
    @Enumerated(EnumType.STRING)
    private VictoryMode victoryMode;

    private int dominationPercent;
    private int victoryHoldHours;
    private int keepCount;
    private int keepPercent;

    /** The language of the names the game gives villages (02-game-rules §2). */
    @Enumerated(EnumType.STRING)
    private VillageNameLanguage villageNameLanguage;

    /** The night bonus (02-game-rules §8.1). */
    private boolean nightBonusEnabled;

    private int nightBonusStartHour;
    private int nightBonusEndHour;
    private double nightBonusFactor;

    /** Archers (02-game-rules §5.6). */
    private boolean archersEnabled;

    /** Morale (02-game-rules §8.2); the floor in percent. */
    private boolean moraleEnabled;

    private int moraleFloor;

    /** 02-game-rules §5.7: 0 = the flat noble price. */
    private double noblePriceStep;

    /** Village automation from this many villages on, 0 = off (02-game-rules §25). */
    private int automationVillages;

    /** The tutorial card, its menu row and its refunds (02-game-rules §27). */
    private boolean tutorialEnabled;

    /** A world for one human and the lords that sleeps while nobody plays (12 §1). */
    private boolean soloMode;

    /** The kind of round (02-game-rules §33); fixed once the world is open. */
    @Enumerated(EnumType.STRING)
    private WorldMode mode;

    /** The hours a Blitz rests at night (02-game-rules §33.2). */
    private int restStartHour;

    private int restEndHour;

    /** How far built new villages start (02-game-rules §33.4); pre-game only. */
    @Enumerated(EnumType.STRING)
    private StartLevel startLevel;

    /** When a turn runs by itself and how many there are (02-game-rules §35.2). */
    @Enumerated(EnumType.STRING)
    private TurnPace turnPace;

    private int turnMinutes;

    @JdbcTypeCode(SqlTypes.ARRAY)
    private List<Integer> turnHours;

    private int turnLimit;

    /** The CUSTOM difficulty's values; null until the admin first picks CUSTOM. */
    @Convert(converter = NpcDifficultyConverter.class)
    @JdbcTypeCode(SqlTypes.JSON)
    private NpcBalanceSettings.Difficulty npcCustom;

    private Instant startedAt;

    /** When the world's content was created ({@code WorldInitializer}); null before. */
    private Instant initializedAt;

    /** True from the first start of a fresh production world until it opens. */
    private boolean pregame;

    /** The host finished or skipped the guided setup: the pre-game page stops offering it. */
    private boolean setupDone;

    /** When the pre-game ends; null = the host has not set a time. */
    private Instant opensAt;

    /** The end date the host set (02-game-rules §22); null = none. */
    private Instant endsAt;

    /** When the world ended; null while it runs. Set = the world is frozen (§22). */
    private Instant endedAt;

    /**
     * The side that meets the victory condition at the last check ({@code VictorySide.key()}), null
     * if none; {@link #victoryLeaderSince} is when it first met it without a break.
     */
    private String victoryLeader;

    private Instant victoryLeaderSince;

    /**
     * When the world fell asleep or was paused (12-solo-and-allies §3), null while it runs: its
     * game time stands still here until the wake.
     */
    private Instant asleepSince;

    /** The host's pause: stays asleep until the host presses play. */
    private boolean paused;

    /** The host's fast forward: 1, 2 or 4. */
    private short clockSpeed = 1;

    /**
     * A Blitz never falls asleep or wakes at a moment before this one: when it opened, last woke,
     * was reopened or got other rest hours. So a night that has already been played stays played.
     */
    private Instant nightsFrom;

    /** What the map and the lords are rolled from (02-game-rules §34); null = free dice. */
    private Long worldSeed;

    /** The seed code of the world as it was created; null before, and without a seed. */
    private String createdCode;

    /** How many players got their first village. */
    private int playersPlaced;

    protected WorldSettingsEntity() {}

    public WorldSettings toSettings() {
        return WorldSettings.builder()
                .name(name)
                .speed(speed)
                .unitSpeed(unitSpeed)
                .mapSize(mapSize)
                .mapSpread(mapSpread)
                .startResources(startResources)
                .luckRange(luckRange)
                .beginnerProtectionHours(beginnerProtectionHours)
                .nobleMaxDistance(nobleMaxDistance)
                .loyaltyRegenPerHour(loyaltyRegenPerHour)
                .buildQueueSize(buildQueueSize)
                .buildQueueMax(buildQueueMax)
                .recruitQueueSize(recruitQueueSize)
                .cancelWindowSeconds(cancelWindowSeconds)
                .barbarianInitialCount(barbarianInitialCount)
                .barbariansPerNewPlayer(barbariansPerNewPlayer)
                .barbarianGrowthEnabled(barbarianGrowthEnabled)
                .tradeMaxRatio(tradeMaxRatio)
                .inviteCode(inviteCode)
                .npcLordCount(npcLordCount)
                .npcDifficulty(npcDifficulty)
                .npcThinkMinutes(npcThinkMinutes)
                .npcCustom(npcCustom)
                .guildsEnabled(guildsEnabled)
                .guildMaxMembers(guildMaxMembers)
                .guildStartTogether(guildStartTogether)
                .guildBannersEnabled(guildBannersEnabled)
                .npcGuildsEnabled(npcGuildsEnabled)
                .npcGuildMaxMembers(npcGuildMaxMembers)
                .barbarianWallsEnabled(barbarianWallsEnabled)
                .barbarianWallStartDays(barbarianWallStartDays)
                .barbarianWallMaxLevel(barbarianWallMaxLevel)
                .barbarianWallsRebuild(barbarianWallsRebuild)
                .unitLevelsEnabled(unitLevelsEnabled)
                .paladinVillagesPerSlot(paladinVillagesPerSlot)
                .paladinMaxSlots(paladinMaxSlots)
                .bannersEnabled(bannersEnabled)
                .bannerDropFactor(bannerDropFactor)
                .standardTheftEnabled(standardTheftEnabled)
                .npcBannersEnabled(npcBannersEnabled)
                .npcLearningEnabled(npcLearningEnabled)
                .npcShipmentsEnabled(npcShipmentsEnabled)
                .marketExchangeRatio(marketExchangeRatio)
                .victoryMode(victoryMode)
                .dominationPercent(dominationPercent)
                .victoryHoldHours(victoryHoldHours)
                .keepCount(keepCount)
                .keepPercent(keepPercent)
                .villageNameLanguage(villageNameLanguage)
                .nightBonusEnabled(nightBonusEnabled)
                .nightBonusStartHour(nightBonusStartHour)
                .nightBonusEndHour(nightBonusEndHour)
                .nightBonusFactor(nightBonusFactor)
                .archersEnabled(archersEnabled)
                .moraleEnabled(moraleEnabled)
                .moraleFloor(moraleFloor)
                .noblePriceStep(noblePriceStep)
                .automationVillages(automationVillages)
                .tutorialEnabled(tutorialEnabled)
                .soloMode(soloMode)
                .mode(mode)
                .restStartHour(restStartHour)
                .restEndHour(restEndHour)
                .startLevel(startLevel)
                .turnPace(turnPace)
                .turnMinutes(turnMinutes)
                .turnHours(turnHours)
                .turnLimit(turnLimit)
                .build();
    }

    /** When the world was created (the V2 migration ran). Not part of {@link WorldSettings}. */
    public Instant getStartedAt() {
        return startedAt;
    }

    public Instant getInitializedAt() {
        return initializedAt;
    }

    /** The content exists from now on; that ends the pre-game, if there was one. */
    public void markInitialized(Instant at) {
        this.initializedAt = at;
        this.pregame = false;
    }

    public boolean isPregame() {
        return pregame;
    }

    public void setPregame(boolean pregame) {
        this.pregame = pregame;
    }

    public Instant getOpensAt() {
        return opensAt;
    }

    public void setOpensAt(Instant opensAt) {
        this.opensAt = opensAt;
    }

    public Instant getEndsAt() {
        return endsAt;
    }

    public void setEndsAt(Instant endsAt) {
        this.endsAt = endsAt;
    }

    public Instant getEndedAt() {
        return endedAt;
    }

    public boolean isSetupDone() {
        return setupDone;
    }

    public void markSetupDone() {
        this.setupDone = true;
    }

    public void setEndedAt(Instant endedAt) {
        this.endedAt = endedAt;
    }

    public String getVictoryLeader() {
        return victoryLeader;
    }

    public Instant getVictoryLeaderSince() {
        return victoryLeaderSince;
    }

    /** The side that meets the condition since {@code since}; both null = nobody. */
    public void setVictoryLeader(String leader, Instant since) {
        this.victoryLeader = leader;
        this.victoryLeaderSince = since;
    }

    public Instant getAsleepSince() {
        return asleepSince;
    }

    public boolean isPaused() {
        return paused;
    }

    public int getClockSpeed() {
        return clockSpeed;
    }

    /** Asleep since {@code since} (null = awake), paused or not. */
    void setAsleep(Instant since, boolean paused) {
        this.asleepSince = since;
        this.paused = since != null && paused;
    }

    public Instant getNightsFrom() {
        return nightsFrom;
    }

    /** Null keeps a value. */
    void setTurnPace(TurnPace pace, Integer minutes, List<Integer> hours, Integer limit) {
        if (pace != null) {
            turnPace = pace;
        }
        if (minutes != null) {
            turnMinutes = minutes;
        }
        if (hours != null) {
            turnHours = hours.stream().distinct().sorted().toList();
        }
        if (limit != null) {
            turnLimit = limit;
        }
    }

    /** No limit any more: the host took the end of the last turn back. */
    void liftTurnLimit() {
        this.turnLimit = 0;
    }

    void setNightsFrom(Instant at) {
        this.nightsFrom = at;
    }

    Long getWorldSeed() {
        return worldSeed;
    }

    void setWorldSeed(long seed) {
        this.worldSeed = seed;
    }

    String getCreatedCode() {
        return createdCode;
    }

    void setCreatedCode(String code) {
        this.createdCode = code;
    }

    /** Counts one more player with a first village; which one it is (1, 2, 3, …). */
    int placeNextPlayer() {
        return ++playersPlaced;
    }

    void setClockSpeed(int speed) {
        this.clockSpeed = (short) speed;
    }

    /**
     * Moves the game clocks of this row on by {@code by} (a wake, a reopen or a fast-forward step,
     * {@code FrozenTime}): when the world opened (the barbarian walls count from it), the end date
     * and since when the victory leader holds. Null stays null.
     */
    void shiftClocks(Duration by) {
        initializedAt = initializedAt == null ? null : initializedAt.plus(by);
        // a Blitz ends when the host said, whatever nights lie before it
        endsAt = endsAt == null || mode == WorldMode.BLITZ ? endsAt : endsAt.plus(by);
        victoryLeaderSince = victoryLeaderSince == null ? null : victoryLeaderSince.plus(by);
    }

    /** Pre-game only: what is fixed once the content is created (the spread too). */
    void applySetup(
            Integer newMapSize,
            MapSpread newMapSpread,
            Integer newBarbarianInitialCount,
            Integer newNpcLordCount,
            WorldMode newMode,
            StartLevel newStartLevel) {
        if (newMapSize != null) {
            mapSize = newMapSize;
        }
        if (newMapSpread != null) {
            mapSpread = newMapSpread;
        }
        if (newBarbarianInitialCount != null) {
            barbarianInitialCount = newBarbarianInitialCount;
        }
        if (newNpcLordCount != null) {
            npcLordCount = newNpcLordCount;
        }
        if (newMode != null) {
            mode = newMode;
        }
        if (newStartLevel != null) {
            startLevel = newStartLevel;
        }
    }

    /** Applies the admin's changes; what {@link WorldSettingsUpdateRequest} leaves out stays. */
    void apply(WorldSettingsUpdateRequest u) {
        name = u.name();
        speed = u.speed();
        unitSpeed = u.unitSpeed();
        startResources = u.startResources();
        luckRange = u.luckRange();
        beginnerProtectionHours = u.beginnerProtectionHours();
        nobleMaxDistance = u.nobleMaxDistance();
        loyaltyRegenPerHour = u.loyaltyRegenPerHour();
        buildQueueSize = u.buildQueueSize();
        buildQueueMax = u.buildQueueMax();
        recruitQueueSize = u.recruitQueueSize();
        cancelWindowSeconds = u.cancelWindowSeconds();
        barbariansPerNewPlayer = u.barbariansPerNewPlayer();
        barbarianGrowthEnabled = u.barbarianGrowthEnabled();
        tradeMaxRatio = u.tradeMaxRatio();
        inviteCode = u.inviteCode().strip();
        npcThinkMinutes = u.npcThinkMinutes();
        // Left out (null) = unchanged, so an older client or script keeps working.
        if (u.guildsEnabled() != null) {
            guildsEnabled = u.guildsEnabled();
        }
        if (u.guildMaxMembers() != null) {
            guildMaxMembers = u.guildMaxMembers();
        }
        if (u.guildStartTogether() != null) {
            guildStartTogether = u.guildStartTogether();
        }
        if (u.guildBannersEnabled() != null) {
            guildBannersEnabled = u.guildBannersEnabled();
        }
        if (u.npcGuildsEnabled() != null) {
            npcGuildsEnabled = u.npcGuildsEnabled();
        }
        if (u.npcGuildMaxMembers() != null) {
            npcGuildMaxMembers = u.npcGuildMaxMembers();
        }
        if (u.barbarianWallsEnabled() != null) {
            barbarianWallsEnabled = u.barbarianWallsEnabled();
        }
        if (u.barbarianWallStartDays() != null) {
            barbarianWallStartDays = u.barbarianWallStartDays();
        }
        if (u.barbarianWallMaxLevel() != null) {
            barbarianWallMaxLevel = u.barbarianWallMaxLevel();
        }
        if (u.barbarianWallsRebuild() != null) {
            barbarianWallsRebuild = u.barbarianWallsRebuild();
        }
        if (u.unitLevelsEnabled() != null) {
            unitLevelsEnabled = u.unitLevelsEnabled();
        }
        if (u.paladinVillagesPerSlot() != null) {
            paladinVillagesPerSlot = u.paladinVillagesPerSlot();
        }
        if (u.paladinMaxSlots() != null) {
            paladinMaxSlots = u.paladinMaxSlots();
        }
        if (u.bannersEnabled() != null) {
            bannersEnabled = u.bannersEnabled();
        }
        if (u.bannerDropFactor() != null) {
            bannerDropFactor = u.bannerDropFactor();
        }
        if (u.standardTheftEnabled() != null) {
            standardTheftEnabled = u.standardTheftEnabled();
        }
        if (u.npcBannersEnabled() != null) {
            npcBannersEnabled = u.npcBannersEnabled();
        }
        if (u.npcLearningEnabled() != null) {
            npcLearningEnabled = u.npcLearningEnabled();
        }
        if (u.npcShipmentsEnabled() != null) {
            npcShipmentsEnabled = u.npcShipmentsEnabled();
        }
        if (u.marketExchangeRatio() != null) {
            marketExchangeRatio = u.marketExchangeRatio();
        }
        if (u.victoryMode() != null) {
            victoryMode = u.victoryMode();
        }
        if (u.dominationPercent() != null) {
            dominationPercent = u.dominationPercent();
        }
        if (u.victoryHoldHours() != null) {
            victoryHoldHours = u.victoryHoldHours();
        }
        if (u.keepCount() != null) {
            keepCount = u.keepCount();
        }
        if (u.keepPercent() != null) {
            keepPercent = u.keepPercent();
        }
        if (u.villageNameLanguage() != null) {
            villageNameLanguage = u.villageNameLanguage();
        }
        if (u.nightBonusEnabled() != null) {
            nightBonusEnabled = u.nightBonusEnabled();
        }
        if (u.nightBonusStartHour() != null) {
            nightBonusStartHour = u.nightBonusStartHour();
        }
        if (u.nightBonusEndHour() != null) {
            nightBonusEndHour = u.nightBonusEndHour();
        }
        if (u.nightBonusFactor() != null) {
            nightBonusFactor = u.nightBonusFactor();
        }
        if (u.archersEnabled() != null) {
            archersEnabled = u.archersEnabled();
        }
        if (u.moraleEnabled() != null) {
            moraleEnabled = u.moraleEnabled();
        }
        if (u.moraleFloor() != null) {
            moraleFloor = u.moraleFloor();
        }
        if (u.noblePriceStep() != null) {
            noblePriceStep = u.noblePriceStep();
        }
        if (u.automationVillages() != null) {
            automationVillages = u.automationVillages();
        }
        if (u.tutorialEnabled() != null) {
            tutorialEnabled = u.tutorialEnabled();
        }
        if (u.soloMode() != null) {
            soloMode = u.soloMode();
        }
        if (u.restStartHour() != null) {
            restStartHour = u.restStartHour();
        }
        if (u.restEndHour() != null) {
            restEndHour = u.restEndHour();
        }
        setTurnPace(u.turnPace(), u.turnMinutes(), u.turnHours(), u.turnLimit());
    }

    public void setNpcDifficulty(NpcDifficulty difficulty) {
        this.npcDifficulty = difficulty;
    }

    public NpcBalanceSettings.Difficulty getNpcCustom() {
        return npcCustom;
    }

    public void setNpcCustom(NpcBalanceSettings.Difficulty custom) {
        this.npcCustom = custom;
    }
}
