package de.bannerfall.report;

import de.bannerfall.common.ErrorCode;
import de.bannerfall.common.NotFoundException;
import de.bannerfall.gamedata.GameData;
import de.bannerfall.notify.GameNotification;
import de.bannerfall.notify.PlayerNotification;
import de.bannerfall.rules.Barbarians;
import de.bannerfall.village.Village;
import de.bannerfall.village.VillageRepository;
import de.bannerfall.world.WorldService;
import de.bannerfall.world.WorldSettings;
import java.time.Clock;
import java.time.Instant;
import java.util.Collection;
import java.util.EnumMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reports (02-game-rules §14): created by the game (battles, supports, later trades and conquests)
 * inside the transaction of what happened, read and deleted by their recipient (04-api).
 */
@Service
public class ReportService {

    private final ReportRepository reports;
    private final VillageRepository villages;
    private final WorldService worldService;
    private final GameData gameData;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    ReportService(
            ReportRepository reports,
            VillageRepository villages,
            WorldService worldService,
            GameData gameData,
            ApplicationEventPublisher events,
            Clock clock) {
        this.villages = villages;
        this.worldService = worldService;
        this.gameData = gameData;
        this.reports = reports;
        this.events = events;
        this.clock = clock;
    }

    /**
     * One report per recipient, all with the same payload. Barbarians ({@code null}) get nothing, a
     * player named twice gets one report. Runs in the caller's transaction, so the reports exist
     * exactly if what they tell about happened. Each recipient is notified (REPORT_CREATED) after
     * commit; {@link ReportsCreated} goes out at once, in the transaction.
     *
     * @param happenedAt the game time (an event's due time, or now in a request)
     * @param recipients player ids; nulls are skipped
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void create(
            ReportKind kind, Instant happenedAt, ReportPayload payload, Long... recipients) {
        Set<Long> playerIds = new LinkedHashSet<>();
        for (Long recipient : recipients) {
            if (recipient != null) {
                playerIds.add(recipient);
            }
        }
        Instant now = clock.instant();
        for (long playerId : playerIds) {
            Report report = reports.save(new Report(playerId, kind, happenedAt, payload, now));
            events.publishEvent(
                    new PlayerNotification(
                            playerId,
                            new GameNotification.ReportCreated(report.getId(), kind, null)));
        }
        if (!playerIds.isEmpty()) {
            events.publishEvent(
                    new ReportsCreated(kind, happenedAt, payload, Set.copyOf(playerIds)));
        }
    }

    /** The list lines of those of these reports the player still has, newest first. */
    @Transactional(readOnly = true)
    public List<ReportItemDto> items(long playerId, Collection<Long> reportIds) {
        return reports
                .findByPlayerIdAndIdInOrderByHappenedAtDescIdDesc(playerId, reportIds)
                .stream()
                .map(ReportItemDto::of)
                .toList();
    }

    /**
     * A page of the player's reports, newest first, with the summaries the list shows.
     *
     * @param filter only the reports of this filter; null for all
     */
    @Transactional(readOnly = true)
    public ReportPageDto list(long playerId, int page, int size, ReportFilter filter) {
        PageRequest request = PageRequest.of(page, size);
        Page<Report> found =
                filter == null
                        ? reports.findVisible(playerId, request)
                        : reports.findVisibleOfKinds(
                                playerId,
                                filter.kinds().stream().map(ReportKind::name).toList(),
                                request);
        var counts = new EnumMap<ReportFilter, Long>(ReportFilter.class);
        for (ReportFilter each : ReportFilter.values()) {
            counts.put(each, 0L);
        }
        for (ReportRepository.KindCount row : reports.countVisibleByKind(playerId)) {
            counts.merge(
                    ReportFilter.of(ReportKind.valueOf(row.getKind())), row.getCount(), Long::sum);
        }
        long newestId = reports.maxIdOfPlayer(playerId);
        return new ReportPageDto(
                found.map(ReportItemDto::of).getContent(),
                page,
                size,
                found.getTotalElements(),
                reports.countUnreadVisible(playerId),
                newestId,
                // up to newestId: a report arriving between the two queries isn't counted either
                reports.countBarbarianWithoutBannerUpTo(playerId, newestId),
                counts);
    }

    /**
     * How many of the player's reports are unread (all pages), not counting copies from players he
     * blocked.
     */
    @Transactional(readOnly = true)
    public long unreadCount(long playerId) {
        return reports.countUnreadVisible(playerId);
    }

    /**
     * One report of the player with its payload; it counts as read from now on.
     *
     * @throws NotFoundException {@code REPORT_NOT_FOUND} if the player has no such report
     */
    @Transactional
    public ReportDto open(long reportId, long playerId) {
        Report report =
                reports.findByIdAndPlayerId(reportId, playerId)
                        .orElseThrow(() -> new NotFoundException(ErrorCode.REPORT_NOT_FOUND));
        reports.markRead(reportId);
        return ReportDto.of(report, worstWall(report.getPayload()));
    }

    /** See {@link ReportDto#worstWall}. */
    private Integer worstWall(ReportPayload payload) {
        if (!(payload instanceof BattleReport battle)
                || battle.outcome() == BattleOutcome.SCOUTS_ONLY
                || battle.defenderSide() != null
                || battle.defender().playerId() != null) {
            return null;
        }
        WorldSettings world = worldService.settings();
        // conquered since: what its new owner built says nothing about the battle
        Optional<Village> stillBarbarian =
                villages.findById(battle.defender().id())
                        .filter(village -> village.getPlayer() == null);
        return Barbarians.worstWall(
                gameData,
                world,
                stillBarbarian.map(village -> village.getBuildings().toMap()).orElse(Map.of()),
                stillBarbarian.map(Village::getPoints).orElse(0));
    }

    /**
     * Deletes one of the player's reports.
     *
     * @throws NotFoundException {@code REPORT_NOT_FOUND} if the player has no such report
     */
    @Transactional
    public void delete(long reportId, long playerId) {
        if (reports.deleteOwned(reportId, playerId) == 0) {
            throw new NotFoundException(ErrorCode.REPORT_NOT_FOUND);
        }
    }

    /**
     * Deletes those of the given reports that are the player's (the list's select mode). Ids of
     * reports that are gone already (deleted in another tab) or someone else's are skipped.
     *
     * @return the number of reports deleted
     */
    @Transactional
    public int deleteSome(long playerId, Collection<Long> reportIds) {
        return reports.deleteOwnedIn(playerId, reportIds);
    }

    /**
     * Deletes all of the player's reports up to {@code upToId} (the newest one the list showed),
     * read or not; reports that came in after it stay.
     *
     * @return the number of reports deleted
     */
    @Transactional
    public int deleteAll(long playerId, long upToId) {
        return reports.deleteOwnedUpTo(playerId, upToId);
    }

    /**
     * Deletes the player's own attack and scout reports on barbarian villages up to {@code upToId},
     * read or not, except those with a new banner or with nobles; reports that came in after it
     * stay.
     *
     * @return the number of reports deleted
     */
    @Transactional
    public int deleteBarbarian(long playerId, long upToId) {
        return reports.deleteBarbarianWithoutBannerUpTo(playerId, upToId);
    }

    /** Marks all of the player's reports as read. */
    @Transactional
    public void markAllRead(long playerId) {
        reports.markAllRead(playerId);
    }
}
