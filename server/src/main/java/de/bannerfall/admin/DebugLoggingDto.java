package de.bannerfall.admin;

/**
 * The answer of {@code PUT /api/admin/debug-logging}.
 *
 * @param enabled the game's code ({@code de.bannerfall}) logs at DEBUG until the server restarts
 */
public record DebugLoggingDto(boolean enabled) {}
