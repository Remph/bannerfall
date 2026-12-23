package de.bannerfall.player;

import static de.bannerfall.TestPlayer.body;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import de.bannerfall.IntegrationTest;
import de.bannerfall.TestPlayer;
import jakarta.persistence.EntityManagerFactory;
import java.util.ArrayList;
import java.util.List;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;

/** The guild ranking (02-game-rules §24): sums over the present members, in every tab. */
@IntegrationTest
class GuildRankingFlowTest {

    /** Far above what other tests leave behind, so the guilds here lead every tab. */
    private static final int HIGH = 100_000_000;

    @Autowired MockMvc mockMvc;
    @Autowired JdbcClient jdbc;
    @Autowired EntityManagerFactory entityManagers;

    private final List<Long> guilds = new ArrayList<>();
    private final List<TestPlayer> players = new ArrayList<>();
    private TestPlayer reader;

    @BeforeEach
    void setUp() throws Exception {
        reader = TestPlayer.register(mockMvc);
    }

    @AfterEach
    void removeGuilds() {
        for (long guild : guilds) {
            jdbc.sql("delete from guild_member where guild_id = ?").param(guild).update();
            jdbc.sql("delete from guild where id = ?").param(guild).update();
        }
        for (TestPlayer player : players) {
            jdbc.sql("update player set npc = false, points = 0 where id = ?")
                    .param(player.playerId)
                    .update();
            jdbc.sql("delete from player_stat where player_id = ?").param(player.playerId).update();
        }
    }

    @Test
    void theTabsAddUpThePresentMembersLordsIncluded() throws Exception {
        TestPlayer strong = member(HIGH + 500, 10);
        TestPlayer lord = member(HIGH + 200, HIGH);
        TestPlayer second = member(HIGH + 400, 300);
        jdbc.sql("update player set npc = true where id in (?, ?)")
                .params(lord.playerId, second.playerId)
                .update();
        long one = guild(strong);
        long lords = guild(lord, second);

        String points = ranking("");
        assertThat(ids(points)).startsWith((int) lords, (int) one);
        assertThat(this.<Integer>field(points, lords, "value")).isEqualTo(2 * HIGH + 600);
        assertThat(this.<Integer>field(points, lords, "points")).isEqualTo(2 * HIGH + 600);
        assertThat(this.<Integer>field(points, lords, "memberCount")).isEqualTo(2);
        assertThat(this.<Integer>field(points, lords, "villageCount")).isEqualTo(2);
        assertThat(this.<Integer>field(points, lords, "rank")).isEqualTo(1);
        assertThat(this.<Integer>field(points, one, "rank")).isEqualTo(2);

        String attackers = ranking("&by=ATTACKER");
        assertThat(ids(attackers).getFirst()).isEqualTo((int) lords);
        assertThat(this.<Integer>field(attackers, lords, "value")).isEqualTo(HIGH + 300);
        assertThat(this.<Integer>field(attackers, one, "value")).isEqualTo(10);
        // nobody of either has taken loot: 0, not left out
        assertThat(this.<Integer>field(ranking("&by=PLUNDERER"), one, "value")).isZero();

        // who leaves takes his numbers along
        jdbc.sql("delete from guild_member where player_id = ?").param(second.playerId).update();
        String after = ranking("");
        assertThat(ids(after)).startsWith((int) one, (int) lords);
        assertThat(this.<Integer>field(after, lords, "value")).isEqualTo(HIGH + 200);
        assertThat(this.<Integer>field(ranking("&by=ATTACKER"), lords, "value")).isEqualTo(HIGH);
    }

    @Test
    void equalGuildsShareARankAndPagesGoOn() throws Exception {
        long first = guild(member(HIGH, 0));
        long second = guild(member(HIGH, 0));
        long third = guild(member(HIGH - 1, 0));

        String all = ranking("");
        assertThat(this.<Integer>field(all, first, "rank")).isEqualTo(1);
        assertThat(this.<Integer>field(all, second, "rank")).isEqualTo(1);
        assertThat(this.<Integer>field(all, third, "rank")).isEqualTo(3);

        String page = body(reader.browser.get("/api/ranking/guilds?page=1&size=1"));
        assertThat(ids(page)).containsExactly((int) second);
        assertThat(JsonPath.<Integer>read(page, "$.entries[0].rank")).isEqualTo(1);
        assertThat(JsonPath.<Integer>read(page, "$.total")).isGreaterThanOrEqualTo(3);

        reader.browser.get("/api/ranking/guilds?by=NOPE").andExpect(status().isBadRequest());
        reader.browser.get("/api/ranking/guilds?size=101").andExpect(status().isBadRequest());
        reader.browser
                .get("/api/ranking/guilds?page=1000")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entries").isEmpty());
    }

    @Test
    void moreGuildsDontMakeMoreStatements() throws Exception {
        guild(member(HIGH, 1));
        long before = statementsOfOneRead();
        for (int i = 0; i < 4; i++) {
            guild(member(HIGH, 1), member(HIGH, 1));
        }
        assertThat(statementsOfOneRead()).isEqualTo(before);
    }

    private long statementsOfOneRead() throws Exception {
        Statistics statistics = entityManagers.unwrap(SessionFactory.class).getStatistics();
        boolean enabled = statistics.isStatisticsEnabled();
        statistics.setStatisticsEnabled(true);
        try {
            statistics.clear();
            ranking("&by=ATTACKER");
            assertThat(statistics.getPrepareStatementCount()).isPositive();
            return statistics.getPrepareStatementCount();
        } finally {
            statistics.setStatisticsEnabled(enabled);
        }
    }

    private String ranking(String query) throws Exception {
        return body(
                reader.browser
                        .get("/api/ranking/guilds?size=100" + query)
                        .andExpect(status().isOk()));
    }

    private static List<Integer> ids(String page) {
        return JsonPath.read(page, "$.entries[*].guildId");
    }

    private <T> T field(String page, long guildId, String name) {
        return JsonPath.<List<T>>read(page, "$.entries[?(@.guildId == " + guildId + ")]." + name)
                .getFirst();
    }

    private TestPlayer member(int points, long killedAttacking) throws Exception {
        TestPlayer player = TestPlayer.register(mockMvc);
        players.add(player);
        jdbc.sql("update player set points = ? where id = ?")
                .params(points, player.playerId)
                .update();
        jdbc.sql("insert into player_stat (player_id, stat, value) values (?, ?, ?)")
                .params(player.playerId, "KILLED_ATTACKING", killedAttacking)
                .update();
        return player;
    }

    private long guild(TestPlayer... members) {
        long number = members[0].playerId;
        long id =
                jdbc.sql(
                                "insert into guild (name, tag, description, created_at)"
                                        + " values (:name, :tag, '', now()) returning id")
                        .param("name", "Rank " + number)
                        .param("tag", "R" + number % 10_000)
                        .query(Long.class)
                        .single();
        guilds.add(id);
        for (TestPlayer member : members) {
            jdbc.sql(
                            "insert into guild_member (player_id, guild_id, role, joined_at)"
                                    + " values (?, ?, 'MEMBER', now())")
                    .params(member.playerId, id)
                    .update();
        }
        return id;
    }
}
