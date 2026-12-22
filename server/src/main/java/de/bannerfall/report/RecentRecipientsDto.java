package de.bannerfall.report;

import java.util.List;

/** The players the caller last sent a report to by name, newest first. */
public record RecentRecipientsDto(List<String> names) {}
