package de.bannerfall.village;

import de.bannerfall.gamedata.BuildingType;
import de.bannerfall.gamedata.GameData;
import de.bannerfall.rules.BuildRules;
import java.util.EnumMap;
import java.util.Map;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * The head start of a world with {@code startLevel} TOWN (02-game-rules §33.4), bound from {@code
 * gamedata/start-town.yml}. {@link StartVillage} checks it against the building table at startup.
 *
 * @param resources wood, clay and iron, each
 * @param levels the start levels; a building left out keeps its normal one
 */
@ConfigurationProperties("start-town")
public record StartTown(int resources, Map<BuildingType, Integer> levels) {

    public StartTown {
        levels = levels == null ? Map.of() : Map.copyOf(levels);
        if (resources < 0) {
            throw new IllegalStateException("Invalid start town: resources must not be negative");
        }
    }

    /** Every building's level in a new town. */
    Map<BuildingType, Integer> allLevels(GameData data) {
        Map<BuildingType, Integer> all = new EnumMap<>(BuildingType.class);
        for (BuildingType type : BuildingType.values()) {
            all.put(type, levels.getOrDefault(type, data.building(type).startLevel()));
        }
        return all;
    }

    /** Stops the application if a level doesn't exist or a building's requirements are not met. */
    void validate(GameData data) {
        Map<BuildingType, Integer> all = allLevels(data);
        all.forEach((type, level) -> {
            if (level < 0 || level > data.building(type).maxLevel()) {
                throw new IllegalStateException(
                        "Invalid start town: " + type + " has no level " + level);
            }
            if (level > 0
                    && !BuildRules.missingRequirements(data.building(type).requires(), all)
                            .isEmpty()) {
                throw new IllegalStateException(
                        "Invalid start town: the requirements of " + type + " are not met");
            }
        });
    }
}
