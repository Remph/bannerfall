package de.bannerfall.movement;

import de.bannerfall.turn.TurnStore;
import de.bannerfall.world.WorldService;
import org.springframework.stereotype.Component;

/** The {@link CancelWindow} of this world right now. */
@Component
public class CancelWindows {

    private final WorldService worldService;
    private final TurnStore turns;

    CancelWindows(WorldService worldService, TurnStore turns) {
        this.worldService = worldService;
        this.turns = turns;
    }

    public CancelWindow current() {
        return new CancelWindow(
                worldService.settings().cancelWindowSeconds(), turns.current().gameNow());
    }
}
