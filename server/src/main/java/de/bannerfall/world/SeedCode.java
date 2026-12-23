package de.bannerfall.world;

import de.bannerfall.common.ApiException;
import de.bannerfall.common.ErrorCode;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.zip.CRC32;
import org.springframework.http.HttpStatus;

/**
 * A seed code (02-game-rules §34): what recreates a world's map, lords and settings, as text to
 * copy ("BF1-7K2M-9QXD-…").
 *
 * <p>After "BF" come the version (one character), the seed (eight), the settings that differ from
 * the frozen defaults ({@link SeedCodeFields}) and a checksum (three), in Crockford's base 32,
 * which has no letters that look like digits. A field is the step from the last field's number and
 * its value; the bits after the last one are zero.
 *
 * @param version which way of rolling the map the code was made for; another one than {@link
 *     #VERSION} still brings the settings, but another map
 * @param settings the settings; the name and the invite code are placeholders, a code has neither
 * @param blitzMinutes how long a Blitz lasts from its opening to its end, 0 if not known
 */
record SeedCode(int version, long seed, WorldSettings settings, int blitzMinutes) {

    /**
     * Goes up by one when a code would no longer give the same map or lords: another placement,
     * other start levels, another list the dice draw from (lord names, variants), or another order
     * of rolls. {@code SeedCodeWorldTest} fails when that happens.
     */
    static final int VERSION = 1;

    static final int SEED_BITS = 40;

    private static final String PREFIX = "BF";
    private static final String ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    private static final int CHAR_BITS = 5;
    private static final int CHECK_CHARS = 3;
    private static final int GROUP = 4;

    /** Longer than any real code: a pasted novel is refused before it is read. */
    private static final int MAX_LENGTH = 1000;

    String text() {
        var bits = new SeedCodeBits.Writer();
        bits.fixed(seed, SEED_BITS);
        SeedCodeFields.write(this, bits);
        StringBuilder body = new StringBuilder();
        String all = bits.padded(CHAR_BITS);
        for (int i = 0; i < all.length(); i += CHAR_BITS) {
            body.append(ALPHABET.charAt(Integer.parseInt(all.substring(i, i + CHAR_BITS), 2)));
        }
        char versionChar = ALPHABET.charAt(version);
        body.append(checksum(versionChar + body.toString()));

        StringBuilder text = new StringBuilder(PREFIX).append(versionChar);
        for (int i = 0; i < body.length(); i++) {
            if (i % GROUP == 0) {
                text.append('-');
            }
            text.append(body.charAt(i));
        }
        return text.toString();
    }

    /**
     * Reads a code as people paste it: lower case, spaces, line breaks and missing or other dashes
     * don't matter, and O, I and L are read as the digits they look like.
     *
     * @throws ApiException {@code 400 SEED_CODE_INVALID} if it isn't one or has a typo, {@code 400
     *     SEED_CODE_NEWER} if it holds a setting this version of the game doesn't know
     */
    static SeedCode parse(String pasted) {
        if (pasted.length() > MAX_LENGTH) {
            throw invalid();
        }
        String text =
                pasted.toUpperCase(Locale.ROOT)
                        .replaceAll("[^0-9A-Z]", "")
                        .replace('O', '0')
                        .replace('I', '1')
                        .replace('L', '1');
        int start = PREFIX.length() + 1;
        int end = text.length() - CHECK_CHARS;
        if (!text.startsWith(PREFIX) || (end - start) * CHAR_BITS < SEED_BITS) {
            throw invalid();
        }
        int version = ALPHABET.indexOf(text.charAt(PREFIX.length()));
        String content = text.substring(PREFIX.length(), end);
        if (version < 1 || !checksum(content).equals(text.substring(end))) {
            throw invalid();
        }
        StringBuilder bits = new StringBuilder();
        for (char c : text.substring(start, end).toCharArray()) {
            int value = ALPHABET.indexOf(c);
            if (value < 0) {
                throw invalid();
            }
            for (int bit = CHAR_BITS - 1; bit >= 0; bit--) {
                bits.append((value >> bit) & 1);
            }
        }
        var reader = new SeedCodeBits.Reader(bits.toString());
        return SeedCodeFields.read(version, reader.fixed(SEED_BITS), reader);
    }

    /** Whether this version of the game makes the map and the lords the code was made for. */
    boolean sameMap() {
        return version == VERSION;
    }

    private static String checksum(String content) {
        CRC32 crc = new CRC32();
        crc.update(content.getBytes(StandardCharsets.US_ASCII));
        StringBuilder text = new StringBuilder();
        for (int i = CHECK_CHARS - 1; i >= 0; i--) {
            text.append(ALPHABET.charAt((int) (crc.getValue() >> (i * CHAR_BITS)) & 31));
        }
        return text.toString();
    }

    static ApiException invalid() {
        return new ApiException(
                HttpStatus.BAD_REQUEST,
                ErrorCode.SEED_CODE_INVALID,
                "This is not a complete seed code");
    }

    static ApiException newer() {
        return new ApiException(
                HttpStatus.BAD_REQUEST,
                ErrorCode.SEED_CODE_NEWER,
                "This seed code comes from a newer version of the game");
    }
}
