package de.bannerfall.village;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * The player's tag on his village after {@code PUT /api/villages/{id}/tag}.
 *
 * @param tag capital letters and digits; null once the tag is removed
 * @param color the colour every village with this tag has; null once the tag is removed
 */
public record VillageTagDto(
        long villageId,
        @Schema(nullable = true) String tag,
        @Schema(nullable = true) VillageTagColor color) {}
