package de.bannerfall.movement;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface MovementRepository extends JpaRepository<Movement, Long> {

    /** All movements of a village's units, in any direction (population, 02-game-rules §5.3). */
    List<Movement> findByHomeVillageId(long villageId);

    /** Commands the village has sent that are still on the way (ATTACK, SUPPORT), next first. */
    @Query(
            """
            select m from Movement m
            where m.homeVillage.id = :villageId
              and m.kind <> de.bannerfall.movement.MovementKind.RETURN
            order by m.arriveAt, m.id
            """)
    List<Movement> findOutgoing(long villageId);

    /**
     * Commands the villages have sent that are still on the way (ATTACK, SUPPORT), next first, with
     * their villages and owners read along (the Now list).
     */
    @Query(
            """
            select m from Movement m
              join fetch m.sourceVillage sv left join fetch sv.player
              join fetch m.targetVillage tv left join fetch tv.player
              join fetch m.homeVillage hv left join fetch hv.player
            where m.homeVillage.id in :villageIds
              and m.kind <> de.bannerfall.movement.MovementKind.RETURN
            order by m.arriveAt, m.id
            """)
    List<Movement> findOutgoingOf(Collection<Long> villageIds);

    /**
     * Everything arriving at the villages, next first, with the villages and owners read along (the
     * Now list).
     *
     * @param before {@code TurnStore.visibleBefore()}: somebody else's that left later stay hidden
     */
    @Query(
            """
            select m from Movement m
              join fetch m.sourceVillage sv left join fetch sv.player
              join fetch m.targetVillage tv left join fetch tv.player p
            where m.targetVillage.id in :villageIds
              and (m.departAt < :before or m.ownerPlayerId = p.id)
            order by m.arriveAt, m.id
            """)
    List<Movement> findIncomingTo(Collection<Long> villageIds, Instant before);

    /**
     * Everything arriving at the village, next first: attacks, supports, own units returning.
     *
     * @param before as for {@link #findIncomingTo}
     */
    @Query(
            """
            select m from Movement m join m.targetVillage t left join t.player p
            where t.id = :villageId and (m.departAt < :before or m.ownerPlayerId = p.id)
            order by m.arriveAt, m.id
            """)
    List<Movement> findIncoming(long villageId, Instant before);

    /**
     * Attacks on the way to the village, not counting the owner's own: after a conquest the
     * conqueror's later attacks still head there (they arrive like a support).
     *
     * @param before as for {@link #findIncomingTo}
     */
    @Query(
            """
            select count(m) from Movement m join m.targetVillage t left join t.player p
            where t.id = :villageId
              and m.kind = de.bannerfall.movement.MovementKind.ATTACK
              and (p is null or m.ownerPlayerId <> p.id)
              and m.departAt < :before
            """)
    long countIncomingAttacks(long villageId, Instant before);

    /**
     * Attacks with a paladin that the village has sent and that haven't fought yet: while one is on
     * the way, the village's paladin standard is locked (02-game-rules §21.18).
     */
    @Query(
            """
            select count(m) from Movement m
            where m.homeVillage.id = :villageId
              and m.kind = de.bannerfall.movement.MovementKind.ATTACK
              and m.units.paladin > 0
            """)
    long countPaladinAttacksUnderWay(long villageId);

    /** {@link #countPaladinAttacksUnderWay} for several villages: the ids that have one. */
    @Query(
            """
            select distinct m.homeVillage.id from Movement m
            where m.homeVillage.id in :villageIds
              and m.kind = de.bannerfall.movement.MovementKind.ATTACK
              and m.units.paladin > 0
            """)
    List<Long> findVillagesWithPaladinAttacks(Collection<Long> villageIds);

    /**
     * The player's attacks still on the way, from any of his villages, with their targets and the
     * targets' owners (the farm list's banner chances).
     */
    @Query(
            """
            select m from Movement m join fetch m.targetVillage t left join fetch t.player
            where m.ownerPlayerId = :playerId
              and m.kind = de.bannerfall.movement.MovementKind.ATTACK
            """)
    List<Movement> findAttacksUnderWay(long playerId);

    /**
     * The ids of the villages to lock before the movement itself is read: a handler that read the
     * movement first would keep its old state after waiting for the locks.
     */
    @Query(
            """
            select new de.bannerfall.movement.MovementVillages(m.homeVillage.id, m.targetVillage.id)
            from Movement m where m.id = :id
            """)
    Optional<MovementVillages> findVillagesById(long id);

    /** The home village of a movement that belongs to the player, for the cancel's lock. */
    @Query(
            "select m.homeVillage.id from Movement m where m.id = :id and m.ownerPlayerId ="
                    + " :playerId")
    Optional<Long> findHomeVillageIdOfOwner(long id, long playerId);

    /**
     * The nobles of an attack, read without loading the movement (like {@link #findVillagesById});
     * empty if it is no attack (any more).
     */
    @Query(
            """
            select m.units.noble from Movement m
            where m.id = :id and m.kind = de.bannerfall.movement.MovementKind.ATTACK
            """)
    Optional<Integer> findAttackingNobles(long id);

    /** The other movements of a {@link ReturnWatch}, still on the way. */
    long countByReturnWatchIdAndIdNot(long returnWatchId, long id);
}
