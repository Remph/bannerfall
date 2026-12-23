package de.bannerfall.turn;

/**
 * A player who has a say in when the turn runs: a human with a village who can play.
 *
 * @param away the others don't wait for this player; never together with {@code ready}
 */
record TurnSeat(long playerId, String name, boolean ready, boolean away) {}
