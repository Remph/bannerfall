package de.bannerfall.turn;

/** Where a player is with the turn (02-game-rules §35.2). */
public enum TurnPlayerState {
    PLANNING,
    READY,
    /** The others don't wait for this player, until they come back or press "Ready". */
    AWAY
}
