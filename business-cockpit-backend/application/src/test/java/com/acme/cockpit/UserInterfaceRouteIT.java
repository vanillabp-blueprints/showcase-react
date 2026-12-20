package com.acme.cockpit;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import io.vanillabp.integration.test.utils.SuppressOutputExtension;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.http.HttpStatus;
import org.testcontainers.mongodb.MongoDBContainer;

/**
 * With the profile ui-dev-server, the backend passes every path it does not answer itself to the
 * dev server of the user interface. A small HTTP server stands in for the dev server here.
 */
@ExtendWith(SuppressOutputExtension.class)
@SuppressOutputExtension.SuppressBackgroundOutput
class UserInterfaceRouteIT {

    private static final MongoDBContainer MONGODB = new MongoDBContainer("mongo:8.2.12").withReplicaSet();

    private static final HttpClient HTTP = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    /** What the stand-in of the dev server was asked, one line per request. */
    private static final List<String> requestsOfTheDevServer = new CopyOnWriteArrayList<>();

    private static HttpServer devServer;

    private static ConfigurableApplicationContext cockpit;

    private static int port;

    @BeforeAll
    static void startTheDevServerAndTheCockpit() throws IOException {
        devServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        devServer.createContext("/", UserInterfaceRouteIT::answerLikeTheDevServer);
        devServer.start();
        MONGODB.start();
        cockpit = new SpringApplicationBuilder(CockpitApplication.class)
                .profiles("ui-dev-server")
                .run(
                        "--server.port=0",
                        "--spring.main.banner-mode=off",
                        "--spring.mongodb.uri=" + MONGODB.getReplicaSetUrl("business-cockpit"),
                        "--spring.mail.host=localhost",
                        "--business-cockpit.application-uri=http://localhost",
                        "--business-cockpit.jwt.hmacSHA256-base64=" + Base64.getEncoder().encodeToString(new byte[32]),
                        "--business-cockpit.notification.smtp.from=cockpit@localhost",
                        "--business-cockpit.user-directory.keycloak.server-url=http://localhost:1",
                        "--business-cockpit.user-directory.keycloak.client-secret=unused",
                        "--bpms-api.username=workflow-modules",
                        "--bpms-api.password={noop}reporting-secret",
                        "--actuator.username=operations",
                        "--actuator.password=operations-secret",
                        // the stand-in listens on a free port instead of the fixed one of the profile
                        "--user-interface.uri=http://127.0.0.1:" + devServer.getAddress().getPort());
        port = ((WebServerApplicationContext) cockpit).getWebServer().getPort();
    }

    @AfterAll
    static void stopTheCockpitAndTheDevServer() {
        if (cockpit != null) {
            cockpit.close();
        }
        MONGODB.stop();
        if (devServer != null) {
            devServer.stop(0);
        }
    }

    @BeforeEach
    void forgetTheRequestsOfTheLastTest() {
        requestsOfTheDevServer.clear();
    }

    @Test
    void BE_031_the_profile_names_the_dev_server_on_its_fixed_address() throws IOException {
        try (InputStream profile = getClass().getResourceAsStream("/config/application-ui-dev-server.yaml")) {
            assertThat(new String(profile.readAllBytes(), StandardCharsets.UTF_8))
                    .contains("uri: http://127.0.0.1:5173");
        }
    }

    @Test
    void BE_031_a_file_of_the_user_interface_comes_from_the_dev_server_over_http_1_1() {
        final var bundle = get("/assets/index-1234.js");

        assertThat(bundle.statusCode()).isEqualTo(HttpStatus.OK.value());
        assertThat(bundle.body()).isEqualTo("dev server: /assets/index-1234.js");
        assertThat(requestsOfTheDevServer).containsExactly("GET /assets/index-1234.js HTTP/1.1 upgrade=none");
    }

    @Test
    void BE_031_the_header_of_the_dev_server_reaches_the_browser() {
        final var bundle = get("/assets/index-1234.js");

        assertThat(bundle.headers().firstValue("Cache-Control")).hasValue("no-cache");
    }

    @Test
    void BE_031_the_route_sits_behind_the_security_chain() {
        final var deepLink = get("/tasks/4711");

        assertThat(deepLink.statusCode()).isEqualTo(HttpStatus.UNAUTHORIZED.value());
        assertThat(requestsOfTheDevServer).isEmpty();
    }

    @Test
    void BE_031_the_backend_answers_its_own_paths_itself() {
        final var health = get("/actuator/health");

        assertThat(health.statusCode()).isEqualTo(HttpStatus.OK.value());
        assertThat(health.body()).contains("\"status\":\"UP\"");
        assertThat(requestsOfTheDevServer).isEmpty();
    }

    private static void answerLikeTheDevServer(final HttpExchange exchange) throws IOException {
        final var upgrade = exchange.getRequestHeaders().getFirst("Upgrade");
        requestsOfTheDevServer.add(exchange.getRequestMethod() + " " + exchange.getRequestURI() + " "
                + exchange.getProtocol() + " upgrade=" + (upgrade == null ? "none" : upgrade));
        final var page = ("dev server: " + exchange.getRequestURI()).getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().add("Content-Type", "text/javascript");
        exchange.getResponseHeaders().add("Cache-Control", "no-cache");
        exchange.sendResponseHeaders(HttpStatus.OK.value(), page.length);
        try (var body = exchange.getResponseBody()) {
            body.write(page);
        }
    }

    private static HttpResponse<String> get(final String path) {
        final var request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).GET().build();
        try {
            return HTTP.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (IOException failed) {
            throw new IllegalStateException("The request to " + path + " failed", failed);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("The request to " + path + " was interrupted", interrupted);
        }
    }

}
