package de.bannerfall.turn;

import java.time.Duration;
import org.springframework.stereotype.Component;

/**
 * Keeps requests and the turn apart. Every request that reads or changes the game holds a share for
 * its whole length; the turn begins only once all are back and nothing gets a new one until it is
 * over. Without it a request that passed the filter before the turn could commit inside it, with an
 * order dated before events that have already run, and a page could show half a turn.
 */
@Component
public class TurnLock {

    private int shares;

    /** The turn runs or waits for the last shares; also between two attempts after a failure. */
    private boolean turn;

    TurnLock(TurnStore turns) {
        // stopped in the middle of a turn: nobody gets in before the rest of it has run
        this.turn = turns.current().running();
    }

    /**
     * Takes a share.
     *
     * @param patience how long to wait for a running turn; zero = not at all
     * @return false if the turn still runs: no share was taken
     */
    public synchronized boolean enter(Duration patience) throws InterruptedException {
        long until = System.nanoTime() + patience.toNanos();
        while (turn) {
            long left = (until - System.nanoTime()) / 1_000_000;
            if (left <= 0) {
                return false;
            }
            wait(left);
        }
        shares++;
        return true;
    }

    public synchronized void leave() {
        shares--;
        notifyAll();
    }

    /**
     * The turn wants to begin: new requests are held back from now on.
     *
     * @return false if the last requests did not finish in time; they are let in again
     */
    synchronized boolean begin(Duration patience) throws InterruptedException {
        long until = System.nanoTime() + patience.toNanos();
        boolean resumed = turn;
        turn = true;
        while (shares > 0) {
            long left = (until - System.nanoTime()) / 1_000_000;
            if (left <= 0) {
                turn = resumed;
                notifyAll();
                return false;
            }
            wait(left);
        }
        return true;
    }

    /** The turn is over. Not called when it failed half way: then the next attempt ends it. */
    synchronized void end() {
        turn = false;
        notifyAll();
    }

    /** Whether the turn runs or is about to. */
    public synchronized boolean running() {
        return turn;
    }
}
