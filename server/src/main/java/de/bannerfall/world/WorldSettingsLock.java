package de.bannerfall.world;

import java.util.Optional;

/** The part of {@link WorldSettingsRepository} that Spring Data can't derive from a name. */
interface WorldSettingsLock {

    /**
     * {@code select ... for update} on the settings row, with its values as they are under the
     * lock, also when this transaction has read the row before.
     */
    Optional<WorldSettingsEntity> findWithLockById(short id);
}
