package de.bannerfall.tutorial;

/**
 * The barbarian village the tutorial's first attack points at: the nearest one without a wall,
 * which the five spearmen of the step beat, up to a luck range of about 0.57 even with the worst
 * luck.
 */
public record TutorialTargetDto(long villageId, int x, int y) {}
