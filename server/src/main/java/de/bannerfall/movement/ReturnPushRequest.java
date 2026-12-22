package de.bannerfall.movement;

import jakarta.validation.constraints.NotNull;

/**
 * PUT /api/movements/{id}/return-push: the bell on an outgoing attack or a return, e.g. {@code
 * {"on": true}}.
 */
public record ReturnPushRequest(@NotNull Boolean on) {}
