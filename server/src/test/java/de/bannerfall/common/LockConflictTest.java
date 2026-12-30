package de.bannerfall.common;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import de.bannerfall.IntegrationTest;
import de.bannerfall.TestPlayer;
import de.bannerfall.gamedata.UnitType;
import de.bannerfall.unit.PlayerUnitCount;
import de.bannerfall.village.VillageRepository;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

/** Two transactions in each other's way: the loser hears "try again", not "unexpected error". */
@IntegrationTest
class LockConflictTest {

    @Autowired ApiExceptionHandler handler;
    @Autowired MockMvc mockMvc;
    @Autowired JdbcClient jdbc;
    @Autowired VillageRepository villages;
    @Autowired PlayerUnitCount unitCount;
    @Autowired PlatformTransactionManager transactionManager;

    @BeforeEach
    void twoRows() {
        jdbc.sql("create table lock_conflict (id int primary key, n int not null)").update();
        jdbc.sql("insert into lock_conflict values (1, 0), (2, 0)").update();
    }

    @AfterEach
    void drop() {
        jdbc.sql("drop table lock_conflict").update();
    }

    @RestController
    class Conflicts {

        /** Two transactions lock the two rows crosswise; PostgreSQL throws one of them out. */
        @PostMapping("/deadlock")
        void deadlock() throws Exception {
            CyclicBarrier bothHoldOne = new CyclicBarrier(2);
            CompletableFuture<Void> other =
                    CompletableFuture.runAsync(() -> lock(2, 1, bothHoldOne));
            RuntimeException mine = null;
            try {
                lock(1, 2, bothHoldOne);
            } catch (RuntimeException e) {
                mine = e;
            }
            Throwable theirs = other.handle((_, e) -> e).get(30, TimeUnit.SECONDS);
            throw mine != null ? mine : (RuntimeException) theirs.getCause();
        }

        @PostMapping("/stale")
        void stale() {
            throw new ObjectOptimisticLockingFailureException("Village", 1L);
        }
    }

    private void lock(int first, int second, CyclicBarrier bothHoldOne) {
        new TransactionTemplate(transactionManager)
                .executeWithoutResult(_ -> {
                    add(first);
                    try {
                        bothHoldOne.await(10, TimeUnit.SECONDS);
                    } catch (Exception e) {
                        throw new IllegalStateException(e);
                    }
                    add(second);
                });
    }

    private void add(int id) {
        jdbc.sql("update lock_conflict set n = n + 1 where id = ?").param(id).update();
    }

    @Test
    void aDeadlockAsksToTryAgain() throws Exception {
        expectTryAgain("/deadlock");
    }

    @Test
    void aRowSomebodyElseChangedAsksToTryAgain() throws Exception {
        expectTryAgain("/stale");
    }

    @Test
    void aConflictFoundByAFlushByHandCountsAsOneToo() throws Exception {
        long village = TestPlayer.register(mockMvc).villageId;
        assertThatThrownBy(() ->
                        new TransactionTemplate(transactionManager)
                                .executeWithoutResult(status -> {
                                    villages.findById(village).orElseThrow().rename("Mine");
                                    jdbc.sql(
                                                    "update village set version = version +"
                                                            + " 1 where id = ?")
                                            .param(village)
                                            .update();
                                    unitCount.owned(1, UnitType.PALADIN);
                                }))
                .isInstanceOf(ConcurrencyFailureException.class);
    }

    private void expectTryAgain(String path) throws Exception {
        MockMvcBuilders.standaloneSetup(new Conflicts())
                .setControllerAdvice(handler)
                .build()
                .perform(post(path))
                .andExpect(status().isServiceUnavailable())
                .andExpect(header().string(HttpHeaders.RETRY_AFTER, "1"))
                .andExpect(jsonPath("$.code").value("TRY_AGAIN"));
    }
}
