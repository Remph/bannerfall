package de.bannerfall.turn;

import de.bannerfall.gamedata.BuildingType;
import de.bannerfall.gamedata.UnitType;
import de.bannerfall.notify.GameNotification;
import de.bannerfall.report.ReportItemDto;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.List;

/**
 * GET /api/turn/summary: what a turn brought the player (02-game-rules §35.4).
 *
 * @param from the game's time before the turn
 * @param to the game's time after it
 * @param playedAt when it was run, in real time
 * @param reports its reports, newest first, without those deleted since
 * @param coming what is on its way to the player's villages at {@code to}; villages with nothing
 *     coming are left out
 * @param events everything else that would have been a toast, in the order it happened
 */
public record TurnSummaryDto(
        int turn,
        Instant from,
        Instant to,
        Instant playedAt,
        List<ReportItemDto> reports,
        List<Built> builds,
        List<Trained> trained,
        List<Researched> research,
        List<Coming> coming,
        List<GameNotification> events) {

    /** A village as it was called when the turn was over. */
    public record Place(long id, @Schema(nullable = true) String name, int x, int y) {}

    /** A building that reached {@code level}, one less than before if {@code demolished}. */
    public record Built(Place village, BuildingType building, int level, boolean demolished) {}

    /** The units a village trained in the turn. */
    public record Trained(Place village, UnitType unit, int count) {}

    /** A unit level whose research was done in the turn. */
    public record Researched(UnitType unit, int level) {}

    /**
     * What is on its way to one village.
     *
     * @param attacks attacks of others, the first one lands at {@code firstAttackAt}
     * @param supports supports, the player's own too
     * @param returns own units on their way home
     */
    public record Coming(
            Place village,
            int attacks,
            @Schema(nullable = true) Instant firstAttackAt,
            int supports,
            @Schema(nullable = true) Instant firstSupportAt,
            int returns,
            @Schema(nullable = true) Instant firstReturnAt) {}
}
