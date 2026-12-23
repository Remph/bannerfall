package de.bannerfall.player;

import de.bannerfall.account.AccountPrincipal;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * {@code GET /api/ranking}, {@code GET /api/ranking/guilds} and {@code GET /api/players/{id}}
 * (04-api, World &amp; player).
 */
@RestController
class RankingController {

    private final RankingService ranking;

    RankingController(RankingService ranking) {
        this.ranking = ranking;
    }

    @GetMapping("/api/ranking")
    RankingPageDto ranking(
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "50") @Min(1) @Max(100) int size,
            @RequestParam(defaultValue = "POINTS") RankingKind by) {
        return ranking.ranking(page, size, by);
    }

    @GetMapping("/api/ranking/guilds")
    GuildRankingPageDto guildRanking(
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "50") @Min(1) @Max(100) int size,
            @RequestParam(defaultValue = "POINTS") RankingKind by) {
        return ranking.guildRanking(page, size, by);
    }

    @GetMapping("/api/players/{id}")
    PlayerProfileDto profile(@PathVariable long id, @AuthenticationPrincipal AccountPrincipal me) {
        return ranking.profile(id, me == null ? null : me.accountId());
    }
}
