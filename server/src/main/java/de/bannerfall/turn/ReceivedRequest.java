package de.bannerfall.turn;

import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/** A request whose body has arrived: reading it never waits for the sender any more. */
final class ReceivedRequest extends HttpServletRequestWrapper {

    private final Body body;

    private ReceivedRequest(HttpServletRequest request, byte[] body) {
        super(request);
        this.body = new Body(body);
    }

    /**
     * Reads the whole body. How large it may be is limited before ({@code AccountGuardFilter}).
     *
     * @param patience for all of it. The container limits the wait for each next byte, which a
     *     sender that drips never reaches.
     * @throws IOException if it takes longer, breaks off or is too large
     */
    static HttpServletRequest of(HttpServletRequest request, Duration patience) throws IOException {
        if (request.getContentLengthLong() == 0) {
            return request;
        }
        long until = System.nanoTime() + patience.toNanos();
        InputStream in = request.getInputStream();
        ByteArrayOutputStream received = new ByteArrayOutputStream();
        byte[] buffer = new byte[8 * 1024];
        int n;
        while ((n = in.read(buffer)) >= 0) {
            received.write(buffer, 0, n);
            if (System.nanoTime() - until > 0) {
                throw new IOException("The request body took longer than " + patience);
            }
        }
        return new ReceivedRequest(request, received.toByteArray());
    }

    @Override
    public ServletInputStream getInputStream() {
        return body;
    }

    @Override
    public BufferedReader getReader() {
        String encoding = getCharacterEncoding();
        return new BufferedReader(
                new InputStreamReader(
                        body,
                        encoding == null ? StandardCharsets.UTF_8 : Charset.forName(encoding)));
    }

    private static final class Body extends ServletInputStream {

        private final ByteArrayInputStream in;

        Body(byte[] bytes) {
            this.in = new ByteArrayInputStream(bytes);
        }

        @Override
        public int read() {
            return in.read();
        }

        @Override
        public int read(byte[] buffer, int offset, int length) {
            return in.read(buffer, offset, length);
        }

        @Override
        public boolean isFinished() {
            return in.available() == 0;
        }

        @Override
        public boolean isReady() {
            return true;
        }

        @Override
        public void setReadListener(ReadListener listener) {
            throw new IllegalStateException("The API reads its bodies blocking");
        }
    }
}
