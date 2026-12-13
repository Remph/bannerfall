package de.bannerfall.config;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.boot.tomcat.autoconfigure.servlet.TomcatServletWebServerAutoConfiguration;
import org.springframework.boot.web.server.autoconfigure.ForwardedHeaderStrategy;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.boot.webmvc.autoconfigure.DispatcherServletAutoConfiguration;
import org.springframework.boot.webmvc.autoconfigure.WebMvcAutoConfiguration;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.io.ClassPathResource;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Behind the proxy the prod profile must take the client's address from X-Forwarded-For through the
 * web server's own valve. Spring Boot 4.2 renamed the property and its value ({@code
 * server.forward-headers-strategy: native} became {@code server.request.header.forwarded.strategy:
 * web-server}); a misspelt key or value would quietly fall back to no strategy at all.
 */
class ProdForwardedHeadersTest {

    @Test
    void prodProfileUsesTheWebServerStrategy() throws IOException {
        StandardEnvironment environment = new StandardEnvironment();
        new YamlPropertySourceLoader()
                .load("prod", new ClassPathResource("application-prod.yml"))
                .forEach(environment.getPropertySources()::addLast);
        Binder binder = Binder.get(environment);

        assertThat(
                        binder.bind(
                                        "server.request.header.forwarded.strategy",
                                        ForwardedHeaderStrategy.class)
                                .get())
                .isEqualTo(ForwardedHeaderStrategy.WEB_SERVER);
        assertThat(binder.bind("server.forward-headers-strategy", String.class).isBound())
                .isFalse();
    }

    /**
     * The binding above only proves the key is spelt right. This starts a real Tomcat with the prod
     * profile's server settings and sends what Caddy sends: the address and scheme must come out of
     * the X-Forwarded-* headers (a request from loopback counts as from a trusted proxy).
     */
    @Test
    void prodProfileTakesClientAddressAndSchemeFromTheProxyHeaders() throws Exception {
        try (ConfigurableApplicationContext context =
                new SpringApplicationBuilder(EchoApplication.class)
                        .profiles("prod")
                        .properties("server.port=0")
                        .run()) {
            int port = ((WebServerApplicationContext) context).getWebServer().getPort();
            HttpResponse<String> response =
                    HttpClient.newHttpClient()
                            .send(
                                    HttpRequest.newBuilder(
                                                    URI.create(
                                                            "http://127.0.0.1:" + port + "/echo"))
                                            .header("X-Forwarded-For", "203.0.113.7")
                                            .header("X-Forwarded-Proto", "https")
                                            .build(),
                                    HttpResponse.BodyHandlers.ofString());

            assertThat(response.body()).isEqualTo("203.0.113.7 https true");
        }
    }

    @Configuration(proxyBeanMethods = false)
    @ImportAutoConfiguration({
        TomcatServletWebServerAutoConfiguration.class,
        DispatcherServletAutoConfiguration.class,
        WebMvcAutoConfiguration.class
    })
    static class EchoApplication {

        @RestController
        static class EchoController {

            @GetMapping("/echo")
            String echo(HttpServletRequest request) {
                return request.getRemoteAddr()
                        + " "
                        + request.getScheme()
                        + " "
                        + request.isSecure();
            }
        }
    }
}
