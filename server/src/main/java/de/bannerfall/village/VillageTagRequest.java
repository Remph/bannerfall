package de.bannerfall.village;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

/**
 * {@code PUT /api/villages/{id}/tag}. An empty or blank tag removes it; otherwise it is checked by
 * {@link VillageTagService#normalise}.
 *
 * @param color the tag's colour, on all of the player's villages with the same tag; null keeps the
 *     colour the tag has, and gives a new one the first free colour
 */
record VillageTagRequest(@NotNull String tag, @Schema(nullable = true) VillageTagColor color) {}
