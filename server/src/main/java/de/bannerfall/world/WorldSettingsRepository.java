package de.bannerfall.world;

import org.springframework.data.jpa.repository.JpaRepository;

interface WorldSettingsRepository
        extends JpaRepository<WorldSettingsEntity, Short>, WorldSettingsLock {}
