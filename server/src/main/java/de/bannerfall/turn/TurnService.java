package de.bannerfall.turn;

import de.bannerfall.common.ApiException;
import de.bannerfall.common.ErrorCode;
import de.bannerfall.common.RealTime;
import de.bannerfall.notify.GameNotification;
import de.bannerfall.world.WorldPhase;
import de.bannerfall.world.WorldService;
import de.bannerfall.world.WorldSettings;
import java.time.Clock;
import java.util.List;
import java.util.Objects;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The turn as players and the host see and steer it (02-game-rules §35.2). */
@Service
public class TurnService {

    private final TurnStore turns;
    private final TurnSeats seats;
    private final TurnEngine engine;
    private final WorldService worldService;
    private final Clock realTime;
    private final String zone;

    TurnService(
            TurnStore turns,
            TurnSeats seats,
            TurnEngine engine,
            WorldService worldService,
            @RealTime Clock realTime,
            @Value("${bannerfall.night-bonus.zone:Europe/Berlin}") String zone) {
        this.turns = turns;
        this.seats = seats;
        this.engine = engine;
        this.worldService = worldService;
        this.realTime = realTime;
        this.zone = zone;
    }

    /** Null in a world that is not in turns. Reads nothing from the database. */
    public TurnInfoDto info() {
        return worldService.settings().turns() ? info(turns.current()) : null;
    }

    private TurnInfoDto info(TurnState state) {
        WorldSettings world = worldService.settings();
        return new TurnInfoDto(
                state.number(),
                world.turnLimit() == 0 ? null : world.turnLimit(),
                state.gameNow(),
                state.running(),
                state.deadline(),
                state.timeLeft() == null ? null : state.timeLeft().toSeconds(),
                state.stopped(),
                world.turnPace(),
                world.turnMinutes(),
                world.turnHours(),
                zone);
    }

    /**
     * @param playerId null for the host
     * @throws ApiException {@code 409 NOT_IN_TURNS} in any other world
     */
    @Transactional(readOnly = true)
    public TurnDto turn(Long playerId) {
        requireTurns();
        return dto(turns.current(), playerId);
    }

    private TurnDto dto(TurnState state, Long playerId) {
        List<TurnDto.TurnPlayer> players =
                seats.all().stream()
                        .map(seat ->
                                new TurnDto.TurnPlayer(seat.playerId(), seat.name(), stateOf(seat)))
                        .toList();
        return new TurnDto(
                info(state),
                players.stream()
                        .filter(player -> Objects.equals(player.id(), playerId))
                        .map(TurnDto.TurnPlayer::state)
                        .findFirst()
                        .orElse(null),
                players);
    }

    private static TurnPlayerState stateOf(TurnSeat seat) {
        if (seat.ready()) {
            return TurnPlayerState.READY;
        }
        return seat.away() ? TurnPlayerState.AWAY : TurnPlayerState.PLANNING;
    }

    /** Ready, or not any more. The last one's request doesn't wait for the turn it starts. */
    @Transactional
    public TurnDto setReady(long playerId, boolean ready) {
        requireTurns();
        seats.setReady(playerId, ready);
        return dto(turns.current(), playerId);
    }

    /** Away for longer: the others don't wait. Orders can still be given. */
    @Transactional
    public TurnDto setAway(long playerId, boolean away) {
        requireTurns();
        seats.setAway(playerId, away);
        return dto(turns.current(), playerId);
    }

    /** The host stops the timer or lets it go on, or changes how the turns are timed. */
    @Transactional
    public void control(TurnControlRequest change) {
        requireTurns();
        if (change.pace() != null
                || change.minutes() != null
                || change.hours() != null
                || change.limit() != null) {
            worldService.updateTurnPace(
                    change.pace(), change.minutes(), change.hours(), change.limit());
        }
        if (change.stopped() != null) {
            turns.change(stored -> {
                TurnState next = change.stopped() ? stored.paused(realTime.instant()) : stored;
                return next.withStopped(change.stopped());
            });
        }
        seats.tell(new GameNotification.TurnChanged());
    }

    /**
     * The host runs the turn now, within a moment.
     *
     * @throws ApiException {@code 409 WORLD_ENDED} once the world has ended
     */
    public void runNow() {
        requireTurns();
        worldService.requireOpen();
        engine.request();
    }

    private void requireTurns() {
        if (!worldService.settings().turns() || worldService.phase() == WorldPhase.PREGAME) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    ErrorCode.NOT_IN_TURNS,
                    "This world is not played in turns");
        }
    }
}
