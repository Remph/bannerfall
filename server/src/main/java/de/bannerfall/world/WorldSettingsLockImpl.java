package de.bannerfall.world;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import java.util.Optional;

/** Found by Spring Data through its name. */
class WorldSettingsLockImpl implements WorldSettingsLock {

    private final EntityManager entityManager;

    WorldSettingsLockImpl(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    @Override
    public Optional<WorldSettingsEntity> findWithLockById(short id) {
        Optional<WorldSettingsEntity> row =
                entityManager
                        .createQuery(
                                "select w from WorldSettingsEntity w where w.id = :id",
                                WorldSettingsEntity.class)
                        .setParameter("id", id)
                        .setLockMode(LockModeType.PESSIMISTIC_WRITE)
                        .getResultList()
                        .stream()
                        .findFirst();
        // Hibernate answers a row this transaction has read before with the object from then, even
        // if the query waited for somebody else's change. An update writes every column, so that
        // object would undo the change (a world that has just opened was back in the pre-game).
        // The query has flushed this transaction's own changes, so the refresh loses none.
        row.ifPresent(entityManager::refresh);
        return row;
    }
}
