package de.bannerfall.world;

/**
 * The kind of round (02-game-rules §33). A setting, never a phase: the account server knows only
 * PREGAME, OPEN and ENDED.
 */
public enum WorldMode {
    /** The world runs day and night. */
    STANDARD,
    /** A weekend round for friends: fast, asleep at night, with a fixed end. */
    BLITZ,
    /** Everybody plans while the world stands still, then a day passes at once. */
    TURNS
}
