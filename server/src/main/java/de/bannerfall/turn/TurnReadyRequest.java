package de.bannerfall.turn;

import jakarta.validation.constraints.NotNull;

/** Body of PUT /api/turn/ready. */
public record TurnReadyRequest(@NotNull Boolean ready) {}
