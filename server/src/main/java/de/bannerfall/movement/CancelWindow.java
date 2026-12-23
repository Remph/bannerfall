package de.bannerfall.movement;

import de.bannerfall.rules.Turns;
import java.time.Instant;

/**
 * Until when a command can be taken back (02-game-rules §6): {@code seconds} after it left. In a
 * world in turns (§35.3) the whole time until the turn runs, and nothing sent before that.
 *
 * @param standing where the game's time stands in a world in turns; null in every other
 */
public record CancelWindow(int seconds, Instant standing) {

    /** Exclusive; null if the movement can't be cancelled at all. */
    Instant until(Movement movement) {
        if (standing == null) {
            return movement.cancellableUntil(seconds);
        }
        return movement.plannedAt(standing) ? standing.plus(Turns.LENGTH) : null;
    }
}
