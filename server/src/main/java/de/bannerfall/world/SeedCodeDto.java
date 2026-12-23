package de.bannerfall.world;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * {@code GET /api/admin/seed-code}: the code that recreates this world (02-game-rules §34).
 *
 * @param code null for a world that was created before there were seeds
 */
public record SeedCodeDto(@Schema(nullable = true) String code) {}
