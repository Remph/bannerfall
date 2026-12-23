package de.bannerfall.player;

/**
 * One line of the guild ranking (04-api, {@code GET /api/ranking/guilds}). All numbers are sums
 * over the members the guild has now: somebody who leaves takes his own along.
 *
 * @param value what this ranking sorts by: the points, or the total of a statistics ranking
 *     (02-game-rules §24)
 */
public record GuildRankingEntryDto(
        long rank,
        long guildId,
        String name,
        String tag,
        long memberCount,
        long villageCount,
        long points,
        long value) {}
