package de.bannerfall.village;

import de.bannerfall.gamedata.BuildingType;
import de.bannerfall.gamedata.GameData;
import de.bannerfall.rules.BuildRules;
import de.bannerfall.world.StartLevel;
import de.bannerfall.world.WorldService;
import java.util.EnumMap;
import java.util.Map;
import org.springframework.stereotype.Component;

/** What a new village of a player or NPC lord starts with in this world (02-game-rules §33.4). */
@Component
public class StartVillage {

    private final WorldService worldService;
    private final int townResources;
    private final Map<BuildingType, Integer> village;
    private final Map<BuildingType, Integer> town;
    private final int headStart;

    StartVillage(WorldService worldService, GameData gameData, StartTown startTown) {
        startTown.validate(gameData);
        this.worldService = worldService;
        this.townResources = startTown.resources();
        this.town = startTown.allLevels(gameData);
        this.village = new EnumMap<>(BuildingType.class);
        for (BuildingType type : BuildingType.values()) {
            village.put(type, gameData.building(type).startLevel());
        }
        this.headStart =
                BuildRules.villagePoints(gameData, town)
                        - BuildRules.villagePoints(gameData, village);
    }

    BuildingLevels levels() {
        var levels = new BuildingLevels();
        (town() ? town : village).forEach(levels::set);
        return levels;
    }

    int resources() {
        return town() ? townResources : worldService.settings().startResources();
    }

    /** The start level of {@code building}: what nobody has built himself. */
    public int level(BuildingType building) {
        return (town() ? town : village).get(building);
    }

    /** The points a player gets from the head start alone; 0 in a world without one. */
    public int headStartPoints() {
        return town() ? headStart : 0;
    }

    private boolean town() {
        return worldService.settings().startLevel() == StartLevel.TOWN;
    }
}
