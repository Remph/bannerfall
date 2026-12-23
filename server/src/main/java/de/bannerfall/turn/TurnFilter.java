package de.bannerfall.turn;

import de.bannerfall.common.ErrorCode;
import de.bannerfall.config.ProblemResponses;
import de.bannerfall.config.RequestPaths;
import de.bannerfall.world.PregameGateFilter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Duration;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Keeps requests out of a running turn (02-game-rules §35.2; {@link TurnLock}). A game order is
 * answered {@code 409 TURN_RUNNING} at once: what it was based on is about to change. Everything
 * else (reading, logging in and registering, the host) waits for the turn, which takes a few
 * seconds, and gets {@code 503 TURN_RUNNING} only if it takes much longer. The chat, messages and
 * push settings have nothing to do with the game's time and go on.
 *
 * <p>The body is read before the share of the lock is taken, and only for so long: a request that
 * sends it slowly, on a bad line or on purpose, would otherwise keep the turn from running for
 * everybody.
 */
public class TurnFilter extends OncePerRequestFilter {

    private static final List<String> APART =
            List.of(
                    "/api/chat/",
                    "/api/guilds/mine/chat/",
                    "/api/messages/",
                    "/api/blocks/",
                    "/api/push/",
                    // the account server ends sessions; a form, which would be gone once read here
                    "/api/auth/backchannel-logout/");

    private final TurnStore turns;
    private final TurnLock lock;
    private final Duration patience;
    private final Duration bodyPatience;

    /**
     * @param patience how long a request waits for a running turn
     * @param bodyPatience how long a request may take to send its body
     */
    public TurnFilter(TurnStore turns, TurnLock lock, Duration patience, Duration bodyPatience) {
        this.turns = turns;
        this.lock = lock;
        this.patience = patience;
        this.bodyPatience = bodyPatience;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String path = RequestPaths.of(request);
        if (!turns.active() || !takesPart(path)) {
            chain.doFilter(request, response);
            return;
        }
        HttpServletRequest whole;
        try {
            whole = ReceivedRequest.of(request, bodyPatience);
        } catch (IOException e) {
            response.setHeader(HttpHeaders.CONNECTION, "close");
            ProblemResponses.write(response, HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST);
            return;
        }
        boolean order = writes(request.getMethod()) && !canWait(path);
        if (!entered(order ? Duration.ZERO : patience)) {
            response.setHeader(HttpHeaders.RETRY_AFTER, "2");
            ProblemResponses.write(
                    response,
                    order ? HttpStatus.CONFLICT : HttpStatus.SERVICE_UNAVAILABLE,
                    ErrorCode.TURN_RUNNING);
            return;
        }
        try {
            chain.doFilter(whole, response);
        } finally {
            lock.leave();
        }
    }

    private boolean entered(Duration wait) {
        try {
            return lock.enter(wait);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    /** The API, without what anybody may ask every few seconds and what is apart from the game. */
    private static boolean takesPart(String path) {
        return path.startsWith("/api/")
                && !path.equals("/api/ping")
                && !path.equals("/api/world/status")
                && !path.equals("/api/world/operator")
                && APART.stream().noneMatch((path + "/")::startsWith);
    }

    /** Writes that are no orders: the account, the host, reports, the simulator. */
    private static boolean canWait(String path) {
        return path.startsWith("/api/auth/") || PregameGateFilter.isOpenWhenEnded(path);
    }

    private static boolean writes(String method) {
        return !(method.equals("GET") || method.equals("HEAD") || method.equals("OPTIONS"));
    }
}
