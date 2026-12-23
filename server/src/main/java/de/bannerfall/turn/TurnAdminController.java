package de.bannerfall.turn;

import de.bannerfall.admin.AdminAuditService;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** The host's hand on the turns (04-api <i>Admin</i>): the timer, the pace, "run it now". */
@RestController
@RequestMapping("/api/admin/turn")
class TurnAdminController {

    private final TurnService turns;
    private final AdminAuditService audit;

    TurnAdminController(TurnService turns, AdminAuditService audit) {
        this.turns = turns;
        this.audit = audit;
    }

    @GetMapping
    TurnDto turn() {
        return turns.turn(null);
    }

    @PutMapping
    TurnDto control(@Valid @RequestBody TurnControlRequest body) {
        TurnInfoDto before = turns.info();
        turns.control(body);
        // read again: the settings are cached until the change has committed
        TurnDto after = turns.turn(null);
        audit.inTransaction(() ->
                audit.record(
                        "TURN_CONTROL",
                        "world",
                        null,
                        AdminAuditService.changes(before, after.turn())));
        return after;
    }

    /** Runs the turn now, whoever is ready; it begins within a moment. */
    @PostMapping("/run")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void run() {
        audit.inTransaction(() -> {
            turns.runNow();
            audit.record("TURN_RUN", "world", null, Map.of());
        });
    }
}
