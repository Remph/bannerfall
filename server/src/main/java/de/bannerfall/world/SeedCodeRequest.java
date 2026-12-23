package de.bannerfall.world;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** {@code POST /api/admin/seed-code/preview}: a code as the host pasted it. */
public record SeedCodeRequest(@NotBlank @Size(max = 1000) String code) {}
