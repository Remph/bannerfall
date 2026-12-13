package de.bannerfall.tutorial;

/**
 * The barbarian village the tutorial's first attack points at (newcomer review 2026-12): the
 * nearest one without a wall, which the five spearmen of the step beat even with the worst luck.
 */
public record TutorialTargetDto(long villageId, int x, int y) {}
