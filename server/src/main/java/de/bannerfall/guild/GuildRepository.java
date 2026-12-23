package de.bannerfall.guild;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface GuildRepository extends JpaRepository<Guild, Long> {

    /**
     * The guild with its row locked until the end of the transaction. Every request that changes
     * who is in a guild (join, leave, kick, hand-over, disband) starts here, so two of them can't
     * overfill a guild or leave it without a leader.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Guild t where t.id = :id")
    Optional<Guild> findForUpdate(long id);

    boolean existsByNameIgnoreCase(String name);

    boolean existsByTagIgnoreCase(String tag);

    /** All guilds, strongest first; equal points by age. Guilds always have at least one member. */
    @Query(
            """
            select new de.bannerfall.guild.GuildSummaryDto(
                       t.id, t.name, t.tag, count(m), coalesce(sum(p.points), 0))
            from Guild t
            join GuildMember m on m.guildId = t.id
            join Player p on p.id = m.playerId
            group by t.id, t.name, t.tag
            order by coalesce(sum(p.points), 0) desc, t.id
            """)
    List<GuildSummaryDto> findSummaries();

    /**
     * A page of the guild ranking: the sums over each guild's present members, best first; equal
     * values share a rank. A guild of NPC lords counts like any other.
     *
     * @param stat the {@code player_stat} total to sort by (02-game-rules §24); null for the points
     */
    @Query(
            value =
                    """
                    select rank() over (order by g.value desc) as rank, g.id as guildId,
                           g.name as name, g.tag as tag, g.members as memberCount,
                           g.villages as villageCount, g.points as points, g.value as value
                    from (select t.id, t.name, t.tag, count(*) as members,
                                 sum(p.village_count) as villages, sum(p.points) as points,
                                 case when cast(:stat as varchar) is null then sum(p.points)
                                      else coalesce(sum(s.value), 0) end as value
                          from guild t
                          join guild_member m on m.guild_id = t.id
                          join player p on p.id = m.player_id
                          left join player_stat s on s.player_id = p.id and s.stat = :stat
                          group by t.id, t.name, t.tag) g
                    order by g.value desc, g.id
                    limit :size offset :offset
                    """,
            nativeQuery = true)
    List<GuildRankingRow> findRankingPage(String stat, int size, long offset);

    /** The guild of a player, empty if he is in none. */
    @Query(
            """
            select new de.bannerfall.guild.GuildRefDto(t.id, t.name, t.tag)
            from GuildMember m join Guild t on t.id = m.guildId
            where m.playerId = :playerId
            """)
    Optional<GuildRefDto> findRefOf(long playerId);
}
