package de.bannerfall;

import org.springframework.jdbc.core.simple.JdbcClient;

/** Map fields for flow tests that move villages around. */
public final class TestFields {

    private TestFields() {}

    /**
     * {@code (x, y)} if no village stands there, else the nearest free field around it. Flow tests
     * move their humans back with it in cleanUp: a human registered later in the same test can have
     * been given the field another one moved away from, and moving both back clashed on
     * village_xy_uq (flaky NPC flow tests in full runs, 2.1.1).
     */
    public static int[] freeFieldNear(JdbcClient jdbc, int x, int y) {
        for (int ring = 0; ring < 50; ring++) {
            for (int dx = -ring; dx <= ring; dx++) {
                for (int dy = -ring; dy <= ring; dy++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) != ring || x + dx < 0 || y + dy < 0) {
                        continue;
                    }
                    boolean taken =
                            jdbc.sql("select count(*) from village where x = ? and y = ?")
                                            .params(x + dx, y + dy)
                                            .query(Long.class)
                                            .single()
                                    > 0;
                    if (!taken) {
                        return new int[] {x + dx, y + dy};
                    }
                }
            }
        }
        throw new IllegalStateException("No free field near " + x + "|" + y);
    }
}
