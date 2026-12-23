package de.bannerfall.event;

/**
 * What an event does when it is due. Every kind in use has exactly one {@link GameEventHandler}
 * (01-architecture §4.6); stored as text, so adding a kind needs no migration.
 */
public enum GameEventKind {
    /** {@code refId} = build_order. */
    BUILD_COMPLETE,
    /** {@code refId} = movement. */
    MOVEMENT_ARRIVE,
    /** {@code refId} = trade_transport. */
    TRADE_ARRIVE,
    /** No {@code refId}: grows all barbarian villages and schedules the next round. */
    BARBARIAN_GROWTH,
    /** {@code refId} = player (NPC lord): one decision round. */
    NPC_THINK,
    /**
     * {@code refId} = 1 (the world): the pre-game ends, the world's content is created and every
     * registered player gets a village.
     */
    WORLD_OPEN,
    /**
     * No {@code refId}: checks the victory condition every few minutes and schedules the next check
     * (02-game-rules §22).
     */
    VICTORY_CHECK,
    /** {@code refId} = 1 (the world): the end date the host set has come (§22). */
    WORLD_END,
    /** {@code refId} = 1 (the world): the last hour before the end of a Blitz has begun (§33). */
    WORLD_LAST_HOUR,
    /**
     * {@code refId} = village: the village automation looks whether it can queue the next line of
     * its build plan or recruit, and schedules its next look (02-game-rules §25).
     */
    AUTOMATION_CHECK,
    /**
     * No {@code refId}: pushes "storage full" for the villages of players who want it, and
     * schedules the next look (01-architecture §4.8b).
     */
    STORAGE_CHECK,
    /**
     * {@code refId} = player (NPC lord): its planned "land together" march on a human's order
     * leaves (12-solo-and-allies §8).
     */
    NPC_ORDER_MARCH,
    /**
     * Only for the event engine's own tests, which register a handler for it. The game has none: a
     * pending TEST event in a real database stops the server at startup.
     */
    TEST,
    /**
     * Only for the event engine's own tests: a kind that never gets a handler, for "no handler"
     * cases.
     */
    TEST_UNHANDLED
}
