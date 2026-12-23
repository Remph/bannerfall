package de.bannerfall.account;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;
import java.util.Locale;
import org.hibernate.annotations.DynamicUpdate;

/**
 * Login identity. The game identity (player) is a separate table.
 *
 * <p>{@code @DynamicUpdate}: an update writes only the columns that changed. A password change
 * hashes between its read and its write; writing every column would undo a ban, a deletion or a
 * role change of that moment.
 */
@Entity
@DynamicUpdate
public class Account {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** As typed at registration, shown in the UI. */
    private String username;

    /** Lower-case username: used for login and uniqueness ("Ben" and "ben" are the same). */
    private String usernameKey;

    /** Null for an account that logs in through the account server ({@link #isLinked}). */
    private String passwordHash;

    /**
     * The OpenID Connect provider and its id of the account (01-architecture §4.9a): set for an
     * account that logs in through the account server, null for a local account.
     */
    private String externalIssuer;

    private String externalSubject;

    @Enumerated(EnumType.STRING)
    private Role role;

    private Instant createdAt;

    /** Set when the admin deletes the player: no login, no respawn. */
    private boolean disabled;

    /** The last successful login (or the registration); null if none was recorded yet. */
    private Instant lastLoginAt;

    /** Banned until then; null = not banned, {@link #PERMANENT_BAN} = for good. */
    private Instant bannedUntil;

    /** Why, shown to the player on the login page; null when not banned. */
    private String banReason;

    /**
     * Raised whenever the account's open sessions must end (ban, password reset or change). A
     * session remembers the value of its login ({@link AccountPrincipal#sessionVersion()}).
     */
    private int sessionVersion;

    /** The end of a ban "for good": far enough away to never come. */
    public static final Instant PERMANENT_BAN = Instant.parse("9999-12-31T00:00:00Z");

    protected Account() {}

    public Account(String username, String passwordHash, Role role, Instant createdAt) {
        this.username = username;
        this.usernameKey = keyOf(username);
        this.passwordHash = passwordHash;
        this.role = role;
        this.createdAt = createdAt;
    }

    /** A new account of a player who logs in through the account server: no password here. */
    public static Account external(
            String username, String issuer, String subject, Role role, Instant createdAt) {
        Account account = new Account(username, null, role, createdAt);
        account.externalIssuer = issuer;
        account.externalSubject = subject;
        return account;
    }

    public static String keyOf(String username) {
        return username.toLowerCase(Locale.ROOT);
    }

    public boolean isDisabled() {
        return disabled;
    }

    public void disable() {
        this.disabled = true;
    }

    /**
     * A new password hash: the host's reset or the player's own change. Ends the account's open
     * sessions: whoever knew the old password is out.
     */
    public void changePasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
        endSessions();
    }

    /**
     * The local account now belongs to the account server's account {@code subject}: from now on it
     * logs in there, its password here is gone, and its open sessions end.
     */
    public void linkTo(String issuer, String subject) {
        this.externalIssuer = issuer;
        this.externalSubject = subject;
        this.passwordHash = null;
        endSessions();
    }

    /** Back to a local account (the host's password reset); a password must follow. */
    public void unlink() {
        this.externalIssuer = null;
        this.externalSubject = null;
    }

    /** Logs in through the account server, not with a password of this world. */
    public boolean isLinked() {
        return externalSubject != null;
    }

    public String getExternalIssuer() {
        return externalIssuer;
    }

    public String getExternalSubject() {
        return externalSubject;
    }

    /** Banned until {@code until}; ends the open sessions. */
    public void ban(Instant until, String reason) {
        this.bannedUntil = until;
        this.banReason = reason;
        endSessions();
    }

    public void unban() {
        this.bannedUntil = null;
        this.banReason = null;
    }

    /** True while a ban lasts. */
    public boolean isBannedAt(Instant now) {
        return bannedUntil != null && bannedUntil.isAfter(now);
    }

    /** Every open session of the account ends at its next request. */
    public void endSessions() {
        sessionVersion++;
    }

    public Instant getBannedUntil() {
        return bannedUntil;
    }

    public String getBanReason() {
        return banReason;
    }

    public int getSessionVersion() {
        return sessionVersion;
    }

    /** Made admin or back to player by the host. */
    public void changeRole(Role role) {
        this.role = role;
    }

    public Instant getLastLoginAt() {
        return lastLoginAt;
    }

    public Long getId() {
        return id;
    }

    public String getUsername() {
        return username;
    }

    public String getUsernameKey() {
        return usernameKey;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public Role getRole() {
        return role;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
