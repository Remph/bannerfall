package de.bannerfall.guild;

/**
 * A human took over the lead of a guild (a handover, or the leader's account is gone). Published
 * inside the change's transaction, so a listener sees the new leader (2.1.1: the allies' warning
 * letter follows the lead).
 */
public record GuildLeaderChanged(long guildId, long leaderId) {}
