package de.bannerfall.farm;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

/**
 * What "send all" did (04-api <i>Farm helper</i>): the list was worked through from the top to the
 * end (an entry the units don't cover does not end the run, it is skipped).
 *
 * @param sent the entries whose attack went out, in list order
 * @param skipped the entries passed over, with the reason, in list order
 */
public record FarmSendAllDto(List<Long> sent, List<Skipped> skipped) {

    /** Why an entry was passed over; the run goes on with the next one. */
    public enum SkipReason {
        /**
         * The village doesn't have the units of the entry's template at home (any more: the entries
         * above may have taken them).
         */
        NOT_ENOUGH_UNITS,
        /** The target player is under beginner protection when the attack would arrive. */
        PROTECTED_TARGET,
        /** The target belongs to the player now (conquered since it was added). */
        OWN_VILLAGE,
        /**
         * The sender is under beginner protection and the target is a player's village: the attack
         * would end that protection, which a single send asks twice for, so "send all" never does.
         */
        ENDS_OWN_PROTECTION,
        /**
         * The target belongs to somebody in the player's guild (a mate or an allied lord): a list
         * written before the two were friends must not attack them with one tap.
         */
        FRIENDLY_TARGET
    }

    /** An entry that was passed over. */
    @Schema(name = "FarmSendAllSkipped")
    public record Skipped(long targetId, SkipReason reason) {}
}
