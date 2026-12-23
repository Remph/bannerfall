package de.bannerfall.turn;

import de.bannerfall.world.TurnPace;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * Body of PUT /api/admin/turn: what the host changes; a missing value stays as it is. A new pace
 * starts the timer afresh.
 *
 * @param stopped true stops the timer, false lets it go on
 * @param limit the world ends after this many turns; 0 = no limit
 */
public record TurnControlRequest(
        @Schema(nullable = true) Boolean stopped,
        @Schema(nullable = true) TurnPace pace,
        @Schema(nullable = true) @Min(1) @Max(60) Integer minutes,
        @Schema(nullable = true) @Size(min = 1, max = 4) List<@NotNull @Min(0) @Max(23) Integer> hours,
        @Schema(nullable = true) @Min(0) @Max(500) Integer limit) {}
