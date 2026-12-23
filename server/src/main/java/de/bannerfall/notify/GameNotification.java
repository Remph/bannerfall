package de.bannerfall.notify;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import de.bannerfall.gamedata.BannerType;
import de.bannerfall.gamedata.BuildingType;
import de.bannerfall.gamedata.ResourceAmounts;
import de.bannerfall.gamedata.ResourceType;
import de.bannerfall.report.ReportKind;
import de.bannerfall.victory.VictorySide;
import de.bannerfall.village.VillageRefDto;
import de.bannerfall.world.EndReason;
import io.swagger.v3.oas.annotations.media.DiscriminatorMapping;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.List;

/**
 * What the server tells one player live over {@code /user/queue/events} (04-api <i>WebSocket</i>).
 * Only a hint for the web client to refetch or show a toast: everything in it can be read through
 * the REST API too, and a client that was offline simply loads the current state. The property
 * {@code type} tells the records apart.
 *
 * <p>Sent with {@link PlayerNotification} after the transaction commits ({@link
 * NotificationPublisher}).
 */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type")
@JsonSubTypes({
    @JsonSubTypes.Type(value = GameNotification.VillageUpdated.class, name = "VILLAGE_UPDATED"),
    @JsonSubTypes.Type(value = GameNotification.IncomingAttack.class, name = "INCOMING_ATTACK"),
    @JsonSubTypes.Type(value = GameNotification.ReportCreated.class, name = "REPORT_CREATED"),
    @JsonSubTypes.Type(value = GameNotification.BuildComplete.class, name = "BUILD_COMPLETE"),
    @JsonSubTypes.Type(value = GameNotification.SupportArrived.class, name = "SUPPORT_ARRIVED"),
    @JsonSubTypes.Type(value = GameNotification.VillageLost.class, name = "VILLAGE_LOST"),
    @JsonSubTypes.Type(value = GameNotification.VillageConquered.class, name = "VILLAGE_CONQUERED"),
    @JsonSubTypes.Type(value = GameNotification.WorldOpened.class, name = "WORLD_OPENED"),
    @JsonSubTypes.Type(value = GameNotification.WorldEnded.class, name = "WORLD_ENDED"),
    @JsonSubTypes.Type(value = GameNotification.WorldLastHour.class, name = "WORLD_LAST_HOUR"),
    @JsonSubTypes.Type(value = GameNotification.WorldTimeMoved.class, name = "WORLD_TIME_MOVED"),
    @JsonSubTypes.Type(value = GameNotification.VictoryClock.class, name = "VICTORY_CLOCK"),
    @JsonSubTypes.Type(value = GameNotification.CourtChanged.class, name = "COURT_CHANGED"),
    @JsonSubTypes.Type(value = GameNotification.GuildInvited.class, name = "GUILD_INVITED"),
    @JsonSubTypes.Type(value = GameNotification.GuildChanged.class, name = "GUILD_CHANGED"),
    @JsonSubTypes.Type(
            value = GameNotification.GuildBannerRaised.class,
            name = "GUILD_BANNER_RAISED"),
    @JsonSubTypes.Type(value = GameNotification.MessageReceived.class, name = "MESSAGE_RECEIVED"),
    @JsonSubTypes.Type(
            value = GameNotification.AchievementEarned.class,
            name = "ACHIEVEMENT_EARNED"),
    @JsonSubTypes.Type(value = GameNotification.BannerFound.class, name = "BANNER_FOUND"),
    @JsonSubTypes.Type(value = GameNotification.BannerStolen.class, name = "BANNER_STOLEN"),
    @JsonSubTypes.Type(value = GameNotification.AttacksReturned.class, name = "ATTACKS_RETURNED"),
    @JsonSubTypes.Type(value = GameNotification.StorageFull.class, name = "STORAGE_FULL"),
    @JsonSubTypes.Type(value = GameNotification.HelpRequested.class, name = "HELP_REQUESTED"),
    @JsonSubTypes.Type(
            value = GameNotification.HelpRequestsChanged.class,
            name = "HELP_REQUESTS_CHANGED"),
    @JsonSubTypes.Type(value = GameNotification.TurnRuns.class, name = "TURN_RUNS"),
    @JsonSubTypes.Type(value = GameNotification.TurnDone.class, name = "TURN_DONE"),
    @JsonSubTypes.Type(value = GameNotification.TurnChanged.class, name = "TURN_CHANGED"),
    @JsonSubTypes.Type(value = GameNotification.TurnWaiting.class, name = "TURN_WAITING")
})
// The same names for the OpenAPI description (added by OpenApiConfig: no REST endpoint returns
// it), so the generated TS types say type: "VILLAGE_UPDATED".
@Schema(
        discriminatorProperty = "type",
        discriminatorMapping = {
            @DiscriminatorMapping(
                    value = "VILLAGE_UPDATED",
                    schema = GameNotification.VillageUpdated.class),
            @DiscriminatorMapping(
                    value = "INCOMING_ATTACK",
                    schema = GameNotification.IncomingAttack.class),
            @DiscriminatorMapping(
                    value = "REPORT_CREATED",
                    schema = GameNotification.ReportCreated.class),
            @DiscriminatorMapping(
                    value = "BUILD_COMPLETE",
                    schema = GameNotification.BuildComplete.class),
            @DiscriminatorMapping(
                    value = "SUPPORT_ARRIVED",
                    schema = GameNotification.SupportArrived.class),
            @DiscriminatorMapping(
                    value = "VILLAGE_LOST",
                    schema = GameNotification.VillageLost.class),
            @DiscriminatorMapping(
                    value = "VILLAGE_CONQUERED",
                    schema = GameNotification.VillageConquered.class),
            @DiscriminatorMapping(
                    value = "WORLD_OPENED",
                    schema = GameNotification.WorldOpened.class),
            @DiscriminatorMapping(
                    value = "WORLD_ENDED",
                    schema = GameNotification.WorldEnded.class),
            @DiscriminatorMapping(
                    value = "WORLD_LAST_HOUR",
                    schema = GameNotification.WorldLastHour.class),
            @DiscriminatorMapping(
                    value = "WORLD_TIME_MOVED",
                    schema = GameNotification.WorldTimeMoved.class),
            @DiscriminatorMapping(
                    value = "VICTORY_CLOCK",
                    schema = GameNotification.VictoryClock.class),
            @DiscriminatorMapping(
                    value = "COURT_CHANGED",
                    schema = GameNotification.CourtChanged.class),
            @DiscriminatorMapping(
                    value = "GUILD_INVITED",
                    schema = GameNotification.GuildInvited.class),
            @DiscriminatorMapping(
                    value = "GUILD_CHANGED",
                    schema = GameNotification.GuildChanged.class),
            @DiscriminatorMapping(
                    value = "GUILD_BANNER_RAISED",
                    schema = GameNotification.GuildBannerRaised.class),
            @DiscriminatorMapping(
                    value = "MESSAGE_RECEIVED",
                    schema = GameNotification.MessageReceived.class),
            @DiscriminatorMapping(
                    value = "ACHIEVEMENT_EARNED",
                    schema = GameNotification.AchievementEarned.class),
            @DiscriminatorMapping(
                    value = "BANNER_FOUND",
                    schema = GameNotification.BannerFound.class),
            @DiscriminatorMapping(
                    value = "BANNER_STOLEN",
                    schema = GameNotification.BannerStolen.class),
            @DiscriminatorMapping(
                    value = "ATTACKS_RETURNED",
                    schema = GameNotification.AttacksReturned.class),
            @DiscriminatorMapping(
                    value = "STORAGE_FULL",
                    schema = GameNotification.StorageFull.class),
            @DiscriminatorMapping(
                    value = "HELP_REQUESTED",
                    schema = GameNotification.HelpRequested.class),
            @DiscriminatorMapping(
                    value = "HELP_REQUESTS_CHANGED",
                    schema = GameNotification.HelpRequestsChanged.class),
            @DiscriminatorMapping(value = "TURN_RUNS", schema = GameNotification.TurnRuns.class),
            @DiscriminatorMapping(value = "TURN_DONE", schema = GameNotification.TurnDone.class),
            @DiscriminatorMapping(
                    value = "TURN_CHANGED",
                    schema = GameNotification.TurnChanged.class),
            @DiscriminatorMapping(
                    value = "TURN_WAITING",
                    schema = GameNotification.TurnWaiting.class)
        })
public sealed interface GameNotification {

    /**
     * Something about the village changed that its owner didn't do himself in a request: a battle
     * (units, wall, buildings, resources, movements), units coming home, a support sent away or a
     * movement towards it cancelled.
     */
    record VillageUpdated(long villageId) implements GameNotification {}

    /**
     * An attack on one of the player's villages was sent. The units stay hidden, like in {@code GET
     * .../incoming}.
     *
     * @param sourcePlayerName null for a barbarian village
     */
    record IncomingAttack(
            long targetVillageId,
            VillageRefDto sourceVillage,
            @Schema(nullable = true) String sourcePlayerName,
            Instant arriveAt)
            implements GameNotification {}

    /**
     * The player got a new report.
     *
     * @param sharedBy the name of the player who sent it; null for a report of the game
     */
    record ReportCreated(long reportId, ReportKind kind, @Schema(nullable = true) String sharedBy)
            implements GameNotification {}

    /**
     * A building of the player's village reached {@code level}: one more, or one less after a
     * demolition ({@code demolished}).
     */
    record BuildComplete(long villageId, BuildingType building, int level, boolean demolished)
            implements GameNotification {}

    /**
     * A support arrived: for the supported village's owner {@code villageId} is that village, for
     * the sender it is the home village of the units (its troops overview shows them elsewhere).
     */
    record SupportArrived(long villageId) implements GameNotification {}

    /**
     * The player's village was conquered by someone else (02-game-rules §10); it belongs to the
     * conqueror now. With no villages left the player has to respawn ({@code needsRespawn}).
     */
    record VillageLost(long villageId) implements GameNotification {}

    /** The player conquered the village; it is one of his villages now. */
    record VillageConquered(long villageId) implements GameNotification {}

    /**
     * The pre-game is over: the world has opened and the player has a village now (or {@code
     * needsRespawn} if the map had no room). The client loads the world and the player again.
     */
    record WorldOpened() implements GameNotification {}

    /**
     * Every game time moved or stopped (12-solo-and-allies §2): a solo world woke up, the host
     * pressed pause or play, a fast-forward step brought every clock closer, or a Blitz fell asleep
     * for the night or woke in the morning. The client loads everything again, without a toast.
     */
    record WorldTimeMoved() implements GameNotification {}

    /**
     * The world has ended (02-game-rules §22): a side won or the end date came. The client shows a
     * toast and loads the world and the result.
     *
     * @param winnerName the winning guild's or player's name; null if nobody held a village
     */
    record WorldEnded(EndReason reason, @Schema(nullable = true) String winnerName)
            implements GameNotification {}

    /**
     * The last hour of a Blitz has begun (02-game-rules §33.5); the client shows a toast. Also
     * pushed, under "World end".
     *
     * @param endsAt when the world ends
     */
    record WorldLastHour(Instant endsAt) implements GameNotification {}

    /**
     * The victory clock started, passed to another side or stopped (02-game-rules §22.2): a side
     * meets the victory condition now and wins at {@code winsAt} unless somebody stops it, or the
     * side that met it no longer does. Sent to every player, so nobody misses the last hours of a
     * world; the client shows a toast and loads the victory state.
     *
     * @param leader the side that meets the condition now; null when the clock stopped
     * @param winsAt when {@code leader} wins if nothing changes; null without a leader
     * @param previous the side that met it before; null if none, or if it owns no village now
     * @param leaderYours whether {@code leader} is the player himself or his guild
     * @param previousYours whether {@code previous} is the player himself or his guild
     */
    record VictoryClock(
            @Schema(nullable = true) VictorySide leader,
            @Schema(nullable = true) Instant winsAt,
            @Schema(nullable = true) VictorySide previous,
            boolean leaderYours,
            boolean previousYours)
            implements GameNotification {}

    /**
     * Another lord guild became the court of a solo world (12-solo-and-allies §6): it has the most
     * points of the lord guilds now. Sent to every human with the victory check; the client shows a
     * toast ("The Bear Court is now the strongest") and loads the victory state.
     *
     * @param court the new court's side ({@code court} set)
     * @param previous the court before; null if it owns no village any more
     */
    record CourtChanged(VictorySide court, @Schema(nullable = true) VictorySide previous)
            implements GameNotification {}

    /** A guild leader invited the player; the client shows a toast and loads the list. */
    record GuildInvited(long guildId, String guildName) implements GameNotification {}

    /**
     * Something changed in the player's guild or about his place in it: somebody joined, left or
     * was kicked, the lead moved, the guild was disbanded, the description changed, an invitation
     * was withdrawn. The client loads the guild again.
     */
    record GuildChanged() implements GameNotification {}

    /**
     * The guild raised its banner to {@code level} (02-game-rules §16.4); every member gets a
     * toast, and {@link GuildChanged} comes with it so the pages reload.
     */
    record GuildBannerRaised(int level) implements GameNotification {}

    /**
     * Another player sent the player a private message; the client shows a toast, bumps the counter
     * and loads the conversation if it is open. Not sent for a blocked sender.
     */
    record MessageReceived(long fromPlayerId, String fromPlayerName) implements GameNotification {}

    /**
     * The player earned an achievement, or the next level of one (02-game-rules §19); the client
     * shows a toast and loads the lists again. {@code level} is 1 for a one-time one, which is not
     * {@code leveled}.
     */
    record AchievementEarned(String achievement, boolean leveled, int level)
            implements GameNotification {}

    /**
     * A won battle dropped a banner into the player's stash (02-game-rules §21.7); the client shows
     * a toast.
     *
     * @param village the village the battle was fought at
     */
    record BannerFound(BannerType bannerType, int tier, VillageRefDto village)
            implements GameNotification {}

    /**
     * Banner thieves took a banner (02-game-rules §21.6.2): sent to the player who lost it ({@code
     * lost}) and to the thief's owner, who has it in his stash now.
     *
     * @param village the village it flew in
     */
    record BannerStolen(BannerType bannerType, int tier, VillageRefDto village, boolean lost)
            implements GameNotification {}

    /**
     * Attacks the player asked to hear about are all home or dead: one manual attack, a train or a
     * farm list run ({@code ReturnWatch}). The client shows a toast; also pushed.
     *
     * @param villageId the home village of the attacks
     * @param target the one target of a single attack or a train; null for a farm list run
     * @param attacks how many attacks it was
     * @param lost attacks nobody came back from
     * @param loot what the survivors carried home, all together
     */
    record AttacksReturned(
            long villageId,
            @Schema(nullable = true) VillageRefDto target,
            int attacks,
            int lost,
            ResourceAmounts loot,
            boolean farmRun)
            implements GameNotification {}

    /**
     * A resource reached the warehouse limit in one of the player's villages, once until it drops
     * below again. Only for players who switched it on for push; the client shows a toast.
     *
     * @param full the resources at the limit
     */
    record StorageFull(long villageId, List<ResourceType> full) implements GameNotification {}

    /**
     * An allied NPC lord asks the player for help (12-solo-and-allies §9): its letter is in
     * Messages, the request strip shows it. The client loads the requests and the inbox and shows a
     * toast; pushed under "Requests from allies".
     *
     * @param requestId the request
     * @param lordId the lord who asks
     * @param lordName its name
     * @param kind {@code SUPPORT} or {@code RESOURCES}
     */
    record HelpRequested(long requestId, long lordId, String lordName, String kind)
            implements GameNotification {}

    /**
     * One of the player's help requests ended without him (answered in time by the battle or the
     * delivery, ignored, called off): the client loads the requests again.
     */
    record HelpRequestsChanged() implements GameNotification {}

    /**
     * The turn begins to run (02-game-rules §35.2): orders are refused until {@link TurnDone}. The
     * client can't read it anywhere, as every answer waits for the turn's end.
     *
     * @param turn the turn that runs
     */
    record TurnRuns(int turn) implements GameNotification {}

    /**
     * A turn is over and the next one is planned (02-game-rules §35): the client loads everything
     * again and opens the summary. Sent once instead of all that happened in the turn; also pushed.
     *
     * @param turn the turn that was run
     */
    record TurnDone(int turn) implements GameNotification {}

    /**
     * Somebody is ready, or not any more, went away or came back, or the host stopped or changed
     * the timer: the client loads the turn again, without a toast.
     */
    record TurnChanged() implements GameNotification {}

    /**
     * Everybody else is ready: the turn waits for this player alone. The client shows a toast; also
     * pushed.
     *
     * @param turn the turn being planned
     */
    record TurnWaiting(int turn) implements GameNotification {}
}
