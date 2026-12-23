package de.bannerfall.turn;

import de.bannerfall.account.AccountPrincipal;
import de.bannerfall.player.PlayerService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** The turn being planned and what the last ones brought (04-api <i>Turns</i>). */
@RestController
@RequestMapping("/api/turn")
class TurnController {

    private final TurnService turns;
    private final TurnSummaries summaries;
    private final PlayerService playerService;

    TurnController(TurnService turns, TurnSummaries summaries, PlayerService playerService) {
        this.turns = turns;
        this.summaries = summaries;
        this.playerService = playerService;
    }

    @GetMapping
    TurnDto turn(@AuthenticationPrincipal AccountPrincipal me) {
        return turns.turn(playerService.idOf(me.accountId()));
    }

    @PutMapping("/ready")
    TurnDto ready(
            @Valid @RequestBody TurnReadyRequest body,
            @AuthenticationPrincipal AccountPrincipal me) {
        return turns.setReady(playerService.idOf(me.accountId()), body.ready());
    }

    @PutMapping("/away")
    TurnDto away(
            @Valid @RequestBody TurnAwayRequest body,
            @AuthenticationPrincipal AccountPrincipal me) {
        return turns.setAway(playerService.idOf(me.accountId()), body.away());
    }

    /** The last turn, or {@code turn}. */
    @GetMapping("/summary")
    TurnSummaryDto summary(
            @RequestParam(required = false) @Min(1) Integer turn,
            @AuthenticationPrincipal AccountPrincipal me) {
        return summaries.summary(playerService.idOf(me.accountId()), turn);
    }
}
