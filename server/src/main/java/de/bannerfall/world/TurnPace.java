package de.bannerfall.world;

/** When the turn of a {@link WorldMode#TURNS} world runs by itself (02-game-rules §35.2). */
public enum TurnPace {
    /** A timer of a few minutes per turn, for an evening together. */
    TABLE,
    /** At fixed hours of the day. */
    DAILY
}
