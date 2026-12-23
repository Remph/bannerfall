package de.bannerfall.report;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;

/**
 * One report with its full payload ({@code GET /api/reports/{id}}).
 *
 * @param payload null if the stored payload can't be read any more (see {@link
 *     ReportPayloadConverter})
 * @param worstWall for a lost attack on a barbarian village, whose report tells nothing of it: the
 *     highest wall it can have ({@link de.bannerfall.rules.Barbarians#worstWall}); null otherwise
 * @param sharedBy who sent this copy and whose view it shows; null for a report the game created
 */
public record ReportDto(
        long id,
        ReportKind kind,
        Instant happenedAt,
        @Schema(nullable = true) ReportPayload payload,
        @Schema(nullable = true) Integer worstWall,
        @Schema(nullable = true) ReportSharedBy sharedBy) {

    static ReportDto of(Report report, Integer worstWall) {
        return new ReportDto(
                report.getId(),
                report.getKind(),
                report.getHappenedAt(),
                report.getPayload(),
                worstWall,
                report.getSharedBy());
    }
}
