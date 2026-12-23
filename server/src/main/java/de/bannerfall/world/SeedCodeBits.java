package de.bannerfall.world;

/**
 * The bits of a {@link SeedCode}, as a text of 0 and 1. Numbers have no fixed width (Exp-Golomb
 * codes): a zero for every bit beyond {@code short} ones, then the number, so small numbers are
 * short and none is too large.
 */
final class SeedCodeBits {

    private SeedCodeBits() {}

    static final class Writer {

        private final StringBuilder bits = new StringBuilder();

        void fixed(long value, int width) {
            for (int bit = width - 1; bit >= 0; bit--) {
                bits.append((value >> bit) & 1);
            }
        }

        /** {@code value ≥ 0}; about {@code shortBits} + 1 bits for a value below 2^shortBits. */
        void number(long value, int shortBits) {
            long shifted = value + (1L << shortBits);
            int width = Long.SIZE - Long.numberOfLeadingZeros(shifted);
            bits.repeat('0', width - 1 - shortBits);
            fixed(shifted, width);
        }

        /** Everything written, with zeros up to a multiple of {@code width}. */
        String padded(int width) {
            return bits + "0".repeat((width - bits.length() % width) % width);
        }
    }

    static final class Reader {

        private final String bits;
        private int next = 0;

        Reader(String bits) {
            this.bits = bits;
        }

        /** Whether only the zeros of the padding are left. */
        boolean atEnd() {
            return bits.indexOf('1', next) < 0;
        }

        long fixed(int width) {
            if (width >= Long.SIZE || next + width > bits.length()) {
                throw SeedCode.invalid();
            }
            long value = width == 0 ? 0 : Long.parseLong(bits.substring(next, next + width), 2);
            next += width;
            return value;
        }

        long number(int shortBits) {
            int first = bits.indexOf('1', next);
            if (first < 0) {
                throw SeedCode.invalid();
            }
            int width = first - next + 1 + shortBits;
            next = first;
            return fixed(width) - (1L << shortBits);
        }
    }
}
