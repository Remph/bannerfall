package de.bannerfall.abuse;

import java.time.Instant;

/** One recorded suspicious request. */
public record AbuseEventDto(long id, AbuseKind kind, String endpoint, String detail, Instant at) {}
