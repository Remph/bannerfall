package de.bannerfall.turn;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

/**
 * GET /api/turn: the turn being planned and who is ready.
 *
 * @param me the player's own state; null without a village (the turn doesn't wait for them)
 * @param players everybody the turn waits for or who is away, by name; NPC lords are not in it
 */
public record TurnDto(
        TurnInfoDto turn, @Schema(nullable = true) TurnPlayerState me, List<TurnPlayer> players) {

    public record TurnPlayer(long id, String name, TurnPlayerState state) {}
}
