package de.bannerfall.guild;

/** One row of {@link GuildRepository#findRankingPage} (a projection of the native query). */
public interface GuildRankingRow {
    long getRank();

    long getGuildId();

    String getName();

    String getTag();

    long getMemberCount();

    long getVillageCount();

    long getPoints();

    /** What the ranking sorts by: the points, or the members' statistics total of its tab. */
    long getValue();
}
