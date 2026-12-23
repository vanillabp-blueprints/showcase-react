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
 * The backend passes every path it does not answer itself to the user interface: without a profile
 * to the nginx image of {@code USER_INTERFACE_URI}, with the profile ui-dev-server to the dev server.
 * Small HTTP servers stand in for the dev server and for the nginx here.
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

    /** What the stand-in of the nginx image was asked, one line per request. */
    private static final List<String> requestsOfTheNginx = new CopyOnWriteArrayList<>();

    private static HttpServer devServer;

    private static HttpServer nginx;

    private static ConfigurableApplicationContext cockpit;

    private static ConfigurableApplicationContext cockpitWithoutProfile;

    private static int port;

    private static int portWithoutProfile;

    @BeforeAll
    static void startTheStandInsAndTheCockpits() throws IOException {
        devServer = standIn("dev server", requestsOfTheDevServer);
        nginx = standIn("nginx", requestsOfTheNginx);
        MONGODB.start();
        // the stand-in listens on a free port instead of the fixed one of the profile
        cockpit = startTheCockpit(new String[] {"ui-dev-server"},
                "--user-interface.uri=http://127.0.0.1:" + devServer.getAddress().getPort());
        port = ((WebServerApplicationContext) cockpit).getWebServer().getPort();
        // application.yaml reads the address of the nginx image from this environment variable
        cockpitWithoutProfile = startTheCockpit(new String[0],
                "--USER_INTERFACE_URI=http://127.0.0.1:" + nginx.getAddress().getPort());
        portWithoutProfile = ((WebServerApplicationContext) cockpitWithoutProfile).getWebServer().getPort();
    }

    private static HttpServer standIn(final String name, final List<String> requests) throws IOException {
        final var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> answerLikeTheUserInterface(exchange, name, requests));
        server.start();
        return server;
    }

    private static ConfigurableApplicationContext startTheCockpit(final String[] profiles, final String addressOfTheUserInterface) {
        return new SpringApplicationBuilder(CockpitApplication.class)
                .profiles(profiles)
                .run(LoginWithoutKeycloak.addedTo(
                        "--server.port=0",
                        "--spring.main.banner-mode=off",
                        "--spring.mongodb.uri=" + MONGODB.getReplicaSetUrl("business-cockpit"),
                        "--spring.mail.host=localhost",
                        "--business-cockpit.application-uri=http://localhost",
                        "--business-cockpit.jwt.hmacSHA256-base64=" + Base64.getEncoder().encodeToString(new byte[32]),
                        "--business-cockpit.notification.smtp.from=cockpit@localhost",
                        "--bpms-api.username=workflow-modules",
                        "--bpms-api.password={noop}reporting-secret",
                        "--actuator.username=operations",
                        "--actuator.password=operations-secret",
                        addressOfTheUserInterface));
    }

    @AfterAll
    static void stopTheCockpitsAndTheStandIns() {
        for (final var context : new ConfigurableApplicationContext[] {cockpit, cockpitWithoutProfile}) {
            if (context != null) {
                context.close();
            }
        }
        MONGODB.stop();
        for (final var server : new HttpServer[] {devServer, nginx}) {
            if (server != null) {
                server.stop(0);
            }
        }
    }

    @BeforeEach
    void forgetTheRequestsOfTheLastTest() {
        requestsOfTheDevServer.clear();
        requestsOfTheNginx.clear();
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
        assertThat(requestsOfTheNginx).isEmpty();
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

    @Test
    void PKG_024_without_the_profile_a_file_of_the_user_interface_comes_from_the_nginx() {
        final var bundle = getWithoutProfile("/assets/index-1234.js");

        assertThat(bundle.statusCode()).isEqualTo(HttpStatus.OK.value());
        assertThat(bundle.body()).isEqualTo("nginx: /assets/index-1234.js");
        assertThat(requestsOfTheNginx).containsExactly("GET /assets/index-1234.js HTTP/1.1 upgrade=none");
        assertThat(requestsOfTheDevServer).isEmpty();
    }

    @Test
    void PKG_024_without_the_profile_the_route_to_the_nginx_sits_behind_the_security_chain() {
        final var deepLink = getWithoutProfile("/tasks/4711");

        assertThat(deepLink.statusCode()).isEqualTo(HttpStatus.UNAUTHORIZED.value());
        assertThat(requestsOfTheNginx).isEmpty();
    }

    @Test
    void PKG_024_without_the_profile_the_cockpit_answers_its_own_paths_itself() {
        final var health = getWithoutProfile("/actuator/health");
        final var informationAboutTheApplication = getWithoutProfile("/gui/api/v1/app/info");

        assertThat(health.statusCode()).isEqualTo(HttpStatus.OK.value());
        assertThat(health.body()).contains("\"status\":\"UP\"");
        // the information about the application is open, as in the library
        assertThat(informationAboutTheApplication.statusCode()).isEqualTo(HttpStatus.OK.value());
        assertThat(informationAboutTheApplication.headers().firstValue("Content-Type")).hasValueSatisfying(type -> assertThat(type).startsWith("application/json"));
        assertThat(requestsOfTheNginx).isEmpty();
    }

    private static void answerLikeTheUserInterface(final HttpExchange exchange, final String name, final List<String> requests)
            throws IOException {
        final var upgrade = exchange.getRequestHeaders().getFirst("Upgrade");
        requests.add(exchange.getRequestMethod() + " " + exchange.getRequestURI() + " "
                + exchange.getProtocol() + " upgrade=" + (upgrade == null ? "none" : upgrade));
        final var page = (name + ": " + exchange.getRequestURI()).getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().add("Content-Type", "text/javascript");
        exchange.getResponseHeaders().add("Cache-Control", "no-cache");
        exchange.sendResponseHeaders(HttpStatus.OK.value(), page.length);
        try (var body = exchange.getResponseBody()) {
            body.write(page);
        }
    }

    private static HttpResponse<String> get(final String path) {
        return get(port, path);
    }

    private static HttpResponse<String> getWithoutProfile(final String path) {
        return get(portWithoutProfile, path);
    }

    private static HttpResponse<String> get(final int portOfTheCockpit, final String path) {
        final var request = HttpRequest.newBuilder(URI.create("http://localhost:" + portOfTheCockpit + path)).GET().build();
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
