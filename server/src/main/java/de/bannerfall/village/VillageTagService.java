package de.bannerfall.village;

import de.bannerfall.common.ApiException;
import de.bannerfall.common.ErrorCode;
import de.bannerfall.common.NotFoundException;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A player's own tags on his villages (02-game-rules §26): at most one per village, read by nobody
 * else. Plain SQL ({@code village_tag}); a row only counts while its player owns the village, and a
 * conquest deletes it ({@link OwnerChange}).
 */
@Service
public class VillageTagService {

    static final int TAG_MAX = 5;

    /** Only ASCII, like a guild tag, so it looks the same on every phone and in every font. */
    private static final Pattern TAG = Pattern.compile("[A-Z0-9]{1," + TAG_MAX + "}");

    private final JdbcClient jdbc;

    VillageTagService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * The trimmed tag in capitals; null for a blank one (removes the tag).
     *
     * @throws ApiException 400 {@code VALIDATION} for more than {@value #TAG_MAX} characters or
     *     anything but letters A-Z and digits
     */
    static String normalise(String raw) {
        String tag = raw == null ? "" : raw.strip().toUpperCase(Locale.ROOT);
        if (tag.isEmpty()) {
            return null;
        }
        if (!TAG.matcher(tag).matches()) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    ErrorCode.VALIDATION,
                    "A village tag has 1 to " + TAG_MAX + " letters or digits");
        }
        return tag;
    }

    /**
     * Writes the tag, or removes it when {@code raw} is blank. The colour belongs to the word: all
     * of the player's villages with this tag take it.
     *
     * @param chosen the colour; null keeps the tag's, and gives a new tag the first free one
     * @throws NotFoundException {@code VILLAGE_NOT_FOUND} unless the player owns the village
     * @throws ApiException 400 {@code VALIDATION} for an invalid tag
     */
    @Transactional
    public VillageTagDto save(long playerId, long villageId, String raw, VillageTagColor chosen) {
        boolean owned =
                jdbc.sql(
                                "select exists (select 1 from village where id = :id and player_id"
                                        + " = :player)")
                        .param("id", villageId)
                        .param("player", playerId)
                        .query(Boolean.class)
                        .single();
        if (!owned) {
            throw new NotFoundException(ErrorCode.VILLAGE_NOT_FOUND);
        }
        String tag = normalise(raw);
        if (tag == null) {
            deleteForVillage(villageId);
            return new VillageTagDto(villageId, null, null);
        }
        VillageTagColor color = chosen == null ? colorFor(playerId, villageId, tag) : chosen;
        jdbc.sql(
                        """
                        insert into village_tag (village_id, player_id, tag, color)
                        values (:village, :player, :tag, :color)
                        on conflict (village_id) do update
                           set player_id = excluded.player_id, tag = excluded.tag,
                               color = excluded.color
                        """)
                .param("village", villageId)
                .param("player", playerId)
                .param("tag", tag)
                .param("color", color.name())
                .update();
        jdbc.sql(
                        """
                        update village_tag set color = :color
                        where player_id = :player and tag = :tag and color <> :color
                        """)
                .param("player", playerId)
                .param("tag", tag)
                .param("color", color.name())
                .update();
        return new VillageTagDto(villageId, tag, color);
    }

    /** The colour the tag has on the player's villages, or the next free one for a new tag. */
    private VillageTagColor colorFor(long playerId, long villageId, String tag) {
        Map<String, VillageTagColor> used = new HashMap<>();
        tagsOf(playerId)
                .forEach((village, own) -> {
                    // the village's present tag is about to go, so its colour may be free
                    if (village != villageId || own.tag().equals(tag)) {
                        used.put(own.tag(), own.color());
                    }
                });
        VillageTagColor known = used.get(tag);
        return known != null ? known : VillageTagColor.next(used.values());
    }

    /** The player's tags on the villages he owns, by village id; untagged villages are left out. */
    public Map<Long, VillageTag> tagsOf(long playerId) {
        Map<Long, VillageTag> tags = new HashMap<>();
        jdbc.sql(
                        """
                        select t.village_id, t.tag, t.color from village_tag t
                        join village v on v.id = t.village_id and v.player_id = t.player_id
                        where t.player_id = :player
                        """)
                .param("player", playerId)
                .query(rs -> {
                    tags.put(
                            rs.getLong("village_id"),
                            new VillageTag(
                                    rs.getString("tag"),
                                    VillageTagColor.valueOf(rs.getString("color"))));
                });
        return tags;
    }

    /** The village changed owner: the old owner's tag goes with it. */
    void deleteForVillage(long villageId) {
        jdbc.sql("delete from village_tag where village_id = :village")
                .param("village", villageId)
                .update();
    }

    /** All tags of a player the host deleted: nobody can read them any more. */
    public void deleteAllOf(long playerId) {
        jdbc.sql("delete from village_tag where player_id = :player")
                .param("player", playerId)
                .update();
    }
}
