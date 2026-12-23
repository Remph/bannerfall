package de.bannerfall.village;

import java.util.Collection;

/**
 * The colours a village tag can have (02-game-rules §26). Red, yellow and green are left out: they
 * mean an enemy, the main button and a friend everywhere else.
 */
public enum VillageTagColor {
    ORANGE,
    PURPLE,
    BLUE,
    PINK,
    CYAN,
    GREY;

    /**
     * The colour a new tag starts with: the first one none of the player's other tags has. Once all
     * are in use, the one the fewest tags have.
     *
     * @param used the colour of each of the player's other tags
     */
    static VillageTagColor next(Collection<VillageTagColor> used) {
        VillageTagColor best = ORANGE;
        long fewest = Long.MAX_VALUE;
        for (VillageTagColor color : values()) {
            long uses = used.stream().filter(color::equals).count();
            if (uses < fewest) {
                best = color;
                fewest = uses;
            }
        }
        return best;
    }
}
