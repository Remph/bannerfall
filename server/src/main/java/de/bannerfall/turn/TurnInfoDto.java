package de.bannerfall.turn;

import de.bannerfall.world.TurnPace;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.List;

/**
 * Where a round in turns is and how it is timed (02-game-rules §35), part of {@code GET /api/world}
 * and {@code GET /api/turn}.
 *
 * @param number the turn being planned, 1 for the first; 0 before the world opens. Once the world
 *     has ended the last one played
 * @param limit the world ends after this many turns; null = no limit
 * @param gameNow where the game's time stands; null before the world opens. Every time of the game
 *     (arrivals, queues, protection) counts from here, not from the server's clock
 * @param running the turn runs right now
 * @param deadline when the turn runs by itself, in real time; null while the timer waits
 * @param timeLeftSeconds what a waiting timer goes on with; null = a whole turn's time
 * @param stopped the host stopped the timer; without this and without a deadline it waits for
 *     somebody to be connected
 * @param minutes the time for a turn with pace TABLE
 * @param hours the hours of the day with pace DAILY, in {@code zone}
 * @param zone an IANA time zone, e.g. {@code Europe/Berlin}
 */
public record TurnInfoDto(
        int number,
        @Schema(nullable = true) Integer limit,
        @Schema(nullable = true) Instant gameNow,
        boolean running,
        @Schema(nullable = true) Instant deadline,
        @Schema(nullable = true) Long timeLeftSeconds,
        boolean stopped,
        TurnPace pace,
        int minutes,
        List<Integer> hours,
        String zone) {}
