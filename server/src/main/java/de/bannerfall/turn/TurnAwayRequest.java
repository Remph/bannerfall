package de.bannerfall.turn;

import jakarta.validation.constraints.NotNull;

/** Body of PUT /api/turn/away. */
public record TurnAwayRequest(@NotNull Boolean away) {}
