package de.bannerfall.turn;

import de.bannerfall.rules.Turns;
import java.time.Duration;
import java.time.Instant;

/**
 * Where a round in turns is (02-game-rules §35), one row in the database.
 *
 * @param gameNow where the game's time stands while everybody plans; while the turn runs still the
 *     moment it started from. Null = no round in turns, the game follows the real time
 * @param number the turn being planned or run, 1 for the first
 * @param running the turn has begun; still set after a crash, so the start goes on with it
 * @param deadline when the turn runs by itself, in real time; null while the timer waits
 * @param timeLeft what a timer that waits has left; null = a whole new one
 * @param stopped the host stopped the timer
 * @param endedAt when the world ended in real time: {@code WorldService.endedAt()} is game time
 */
public record TurnState(
        Instant gameNow,
        int number,
        boolean running,
        Instant deadline,
        Duration timeLeft,
        boolean stopped,
        Instant endedAt) {

    static TurnState first(Instant opened) {
        return new TurnState(opened, 1, false, null, null, false, null);
    }

    TurnState started() {
        return new TurnState(gameNow, number, true, deadline, timeLeft, stopped, endedAt);
    }

    /** The turn is over: the next one is planned at {@code now}. */
    TurnState next(Instant now, Instant newDeadline) {
        return new TurnState(now, number + 1, false, newDeadline, null, stopped, endedAt);
    }

    /** The world ended with this turn: it stays the last one. */
    TurnState over(Instant now) {
        return new TurnState(now, number, false, null, null, stopped, endedAt);
    }

    /**
     * The host took the end back. If it came with a turn, that one is over and the next begins; the
     * number follows from how far the game's time has come since the world {@code opened}.
     */
    public TurnState reopened(Instant opened) {
        long done =
                Math.round(
                        (double) Duration.between(opened, gameNow).toMillis()
                                / Turns.LENGTH.toMillis());
        return new TurnState(gameNow, (int) done + 1, false, null, null, stopped, null);
    }

    TurnState withDeadline(Instant newDeadline) {
        return new TurnState(gameNow, number, running, newDeadline, null, stopped, endedAt);
    }

    TurnState waiting(Duration left) {
        return new TurnState(gameNow, number, running, null, left, stopped, endedAt);
    }

    /** The timer waits from {@code now} on, with what it has left. */
    TurnState paused(Instant now) {
        Duration left = deadline == null ? timeLeft : Duration.between(now, deadline);
        return waiting(left != null && left.isNegative() ? Duration.ZERO : left);
    }

    TurnState withTimer(Instant newDeadline, Duration left) {
        return new TurnState(gameNow, number, running, newDeadline, left, stopped, endedAt);
    }

    TurnState withStopped(boolean nowStopped) {
        return new TurnState(gameNow, number, running, deadline, timeLeft, nowStopped, endedAt);
    }

    /** The world has ended: no turn is waited for any more. */
    public TurnState withEndedAt(Instant at) {
        return new TurnState(gameNow, number, running, null, null, stopped, at);
    }
}
