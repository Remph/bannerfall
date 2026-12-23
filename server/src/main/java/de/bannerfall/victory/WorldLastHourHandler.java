package de.bannerfall.victory;

import de.bannerfall.event.GameEvent;
import de.bannerfall.event.GameEventHandler;
import de.bannerfall.event.GameEventKind;
import java.time.Clock;
import org.springframework.stereotype.Component;

/** The last hour of a Blitz has begun (02-game-rules §33.5): everybody is told once. */
@Component
class WorldLastHourHandler implements GameEventHandler {

    private final VictoryService victory;
    private final Clock clock;

    WorldLastHourHandler(VictoryService victory, Clock clock) {
        this.victory = victory;
        this.clock = clock;
    }

    @Override
    public GameEventKind kind() {
        return GameEventKind.WORLD_LAST_HOUR;
    }

    @Override
    public void handle(GameEvent event) {
        // the clock, not the due time: after a night or a stop only what is left of the hour counts
        victory.lastHour(clock.instant());
    }
}
