package de.bannerfall.player;

import java.util.List;

/**
 * A page of the guild ranking.
 *
 * @param page 0-based
 * @param total how many guilds there are in all
 */
public record GuildRankingPageDto(
        int page, int size, long total, List<GuildRankingEntryDto> entries) {}
