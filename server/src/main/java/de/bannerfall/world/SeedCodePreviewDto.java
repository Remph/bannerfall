package de.bannerfall.world;

/**
 * {@code POST /api/admin/seed-code/preview}: what a pasted code holds (02-game-rules §34).
 *
 * @param code the code as the game writes it
 * @param sameMap false if it was made for another way of rolling the map: the settings still count
 * @param blitzMinutes how long the code's Blitz lasts, 0 if it isn't one or had no end
 * @param settings this world's settings with everything the code sets
 */
public record SeedCodePreviewDto(
        String code, boolean sameMap, int blitzMinutes, AdminWorldSettingsDto settings) {}
