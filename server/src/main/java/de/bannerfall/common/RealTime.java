package de.bannerfall.common;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import org.springframework.beans.factory.annotation.Qualifier;

/**
 * The clock on the wall, for what has nothing to do with the game's time: logins, bans, limits,
 * chat, the timer of a turn. A plain {@code Clock} is the {@link GameClock}, which stands still in
 * a world in turns.
 */
@Qualifier @Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.METHOD})
@Retention(RetentionPolicy.RUNTIME)
public @interface RealTime {}
