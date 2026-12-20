package com.acme.cockpit;

import static org.assertj.core.api.Assertions.assertThat;

import io.vanillabp.integration.test.utils.SuppressOutputExtension;
import java.io.IOException;
import java.net.CookieManager;
import java.net.HttpCookie;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Base64;
import java.util.Optional;
import java.util.regex.Pattern;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.mongodb.MongoDBContainer;
import org.testcontainers.utility.MountableFile;

/**
 * A person logs in at the Keycloak of {@code keycloak/realm.json} and comes back with the cookie of
 * the cockpit. The test walks the redirects one by one, the way a browser does, and fills in the
 * login form of Keycloak.
 */
@ExtendWith(SuppressOutputExtension.class)
@SuppressOutputExtension.SuppressBackgroundOutput
class LoginIT {

    /** The template user of the realm, in the group LOAN_OFFICERS. */
    private static final String USER = "officer";

    private static final String PASSWORD = "officer";

    private static final String COOKIE_OF_THE_COCKPIT = "bc";

    /** An endpoint of the library which answers a user who is logged in, and nobody else. */
    private static final String NEEDS_A_LOGIN = "/gui/api/v1/app/current-user/group-hierarchy";

    /** The same version as the docker-compose.yaml. */
    private static final MongoDBContainer MONGODB = new MongoDBContainer("mongo:8.2.12").withReplicaSet();

    /** The same image and the same realm as the docker-compose.yaml. */
    private static final GenericContainer<?> KEYCLOAK = new GenericContainer<>("quay.io/keycloak/keycloak:26.8.3")
            .withCopyFileToContainer(
                    MountableFile.forHostPath(Path.of("..", "keycloak", "realm.json").toAbsolutePath()),
                    "/opt/keycloak/data/import/realm.json")
            .withEnv("KC_BOOTSTRAP_ADMIN_USERNAME", "admin")
            .withEnv("KC_BOOTSTRAP_ADMIN_PASSWORD", "admin")
            .withCommand("start-dev", "--import-realm")
            .withExposedPorts(8080)
            .waitingFor(Wait.forHttp("/realms/business-cockpit").forPort(8080)
                    .withStartupTimeout(Duration.ofMinutes(3)));

    /** The address the login form of Keycloak sends the user name and the password to. */
    private static final Pattern ACTION_OF_THE_LOGIN_FORM = Pattern.compile("<form[^>]*id=\"kc-form-login\"[^>]*action=\"([^\"]*)\"");

    /** Sends only what a request names itself. */
    private static final HttpClient WITHOUT_COOKIES = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    private static ConfigurableApplicationContext cockpit;

    private static int port;

    private final CookieManager cookies = new CookieManager();

    /** Keeps cookies like a browser, and follows no redirect, so the test sees each one. */
    private final HttpClient browser = HttpClient.newBuilder()
            .cookieHandler(cookies)
            .followRedirects(HttpClient.Redirect.NEVER)
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    @BeforeAll
    static void startKeycloakAndTheCockpit() {
        MONGODB.start();
        KEYCLOAK.start();
        final var keycloak = "http://" + KEYCLOAK.getHost() + ":" + KEYCLOAK.getMappedPort(8080);
        cockpit = new SpringApplicationBuilder(CockpitApplication.class)
                .run(
                        "--server.port=0",
                        "--spring.main.banner-mode=off",
                        "--spring.mongodb.uri=" + MONGODB.getReplicaSetUrl("business-cockpit"),
                        "--spring.mail.host=localhost",
                        "--business-cockpit.application-uri=http://localhost",
                        "--business-cockpit.jwt.hmacSHA256-base64=" + Base64.getEncoder().encodeToString(new byte[32]),
                        "--business-cockpit.notification.smtp.from=cockpit@localhost",
                        // the secrets of keycloak/realm.json, the same as in application-local.yaml
                        "--KEYCLOAK_URL=" + keycloak,
                        "--KEYCLOAK_CLIENT_SECRET=business-cockpit-local",
                        "--KEYCLOAK_DIRECTORY_SECRET=business-cockpit-directory-local",
                        "--user-interface.uri=http://127.0.0.1:1",
                        "--bpms-api.username=workflow-modules",
                        "--bpms-api.password={noop}reporting-secret",
                        "--actuator.username=operations",
                        "--actuator.password=operations-secret");
        port = ((WebServerApplicationContext) cockpit).getWebServer().getPort();
    }

    @AfterAll
    static void stopEverything() {
        if (cockpit != null) {
            cockpit.close();
        }
        KEYCLOAK.stop();
        MONGODB.stop();
    }

    @Test
    void BE_008_the_gui_api_answers_401_without_a_login_and_no_redirect() {
        final var groupHierarchy = get(cockpit(NEEDS_A_LOGIN), "application/json");

        assertThat(groupHierarchy.statusCode()).isEqualTo(HttpStatus.UNAUTHORIZED.value());
        assertThat(groupHierarchy.headers().firstValue(HttpHeaders.LOCATION)).isEmpty();
    }

    @Test
    void BE_005_the_open_paths_answer_without_a_login_and_the_settings_stay_closed() {
        assertThat(get(cockpit("/gui/api/v1/app/info"), "application/json").statusCode())
                .as("the information about the application").isEqualTo(HttpStatus.OK.value());
        final var nobody = get(cockpit("/gui/api/v1/app/current-user"), "application/json");
        assertThat(nobody.statusCode()).as("the current user").isEqualTo(HttpStatus.OK.value());
        assertThat(nobody.body()).as("the current user").isEmpty();

        assertThat(get(cockpit("/gui/api/v1/app/current-user/settings/bc:theme"), "application/json").statusCode())
                .as("a setting of the user").isEqualTo(HttpStatus.UNAUTHORIZED.value());
    }

    @Test
    void BE_007_a_page_without_a_login_goes_to_keycloak_and_comes_back_with_the_cookie_of_the_cockpit() {
        final var page = get(cockpit("/tasks"), "text/html");
        assertThat(page.statusCode()).isEqualTo(HttpStatus.FOUND.value());
        final var startOfTheLogin = location(page);
        assertThat(startOfTheLogin.getPath()).isEqualTo("/oauth2/authorization/keycloak");

        final var toKeycloak = get(startOfTheLogin, "text/html");
        assertThat(toKeycloak.statusCode()).isEqualTo(HttpStatus.FOUND.value());
        final var authorization = location(toKeycloak);
        assertThat(authorization.getPort()).isEqualTo(KEYCLOAK.getMappedPort(8080));
        assertThat(authorization.getQuery()).contains("code_challenge_method=S256");

        final var backAtTheCockpit = logInAtKeycloak(authorization);
        assertThat(location(backAtTheCockpit).getPath()).isEqualTo("/tasks");
        assertThat(cookieOfTheCockpit()).isPresent();

        final var currentUser = get(cockpit("/gui/api/v1/app/current-user"), "application/json");
        assertThat(currentUser.statusCode()).isEqualTo(HttpStatus.OK.value());
        // the id is preferred_username, and the group comes from the user directory
        assertThat(currentUser.body())
                .containsPattern("\"id\"\\s*:\\s*\"" + USER + "\"")
                .contains("\"LOAN_OFFICERS\"");
        assertThat(get(cockpit(NEEDS_A_LOGIN), "application/json").statusCode())
                .isEqualTo(HttpStatus.OK.value());
    }

    @Test
    void BE_010_the_token_counts_in_the_cookie_only_and_never_in_the_authorization_header() {
        logInFromTheStartPage();
        final var token = cookieOfTheCockpit().orElseThrow().getValue();

        // the same token, but without the cookie
        final var withTheHeader = send(WITHOUT_COOKIES, HttpRequest.newBuilder(cockpit(NEEDS_A_LOGIN))
                .header(HttpHeaders.ACCEPT, "application/json")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .GET()
                .build());

        assertThat(withTheHeader.statusCode()).isEqualTo(HttpStatus.UNAUTHORIZED.value());
    }

    @Test
    void BE_005_a_user_of_the_cockpit_gets_no_actuator_endpoint() {
        logInFromTheStartPage();

        assertThat(get(cockpit("/actuator/env"), "application/json").statusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED.value());
    }

    private void logInFromTheStartPage() {
        var next = cockpit("/");
        // to the start of the login, and from there to Keycloak
        for (var redirects = 0; redirects < 2; redirects++) {
            next = location(get(next, "text/html"));
        }
        logInAtKeycloak(next);
        assertThat(cookieOfTheCockpit()).as("the login handed out the cookie of the cockpit").isPresent();
    }

    /** Shows the login form of Keycloak, fills it in and follows the redirects back to the cockpit. */
    private HttpResponse<String> logInAtKeycloak(final URI authorization) {
        final var loginForm = get(authorization, "text/html");
        assertThat(loginForm.statusCode()).as("Keycloak shows its login form").isEqualTo(HttpStatus.OK.value());
        final var action = ACTION_OF_THE_LOGIN_FORM.matcher(loginForm.body());
        assertThat(action.find()).as("the login form of Keycloak has an action").isTrue();

        final var credentials = "username=" + URLEncoder.encode(USER, StandardCharsets.UTF_8)
                + "&password=" + URLEncoder.encode(PASSWORD, StandardCharsets.UTF_8);
        final var codeForTheCockpit = send(browser, HttpRequest.newBuilder(URI.create(action.group(1).replace("&amp;", "&")))
                .header(HttpHeaders.CONTENT_TYPE, "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(credentials))
                .build());
        assertThat(codeForTheCockpit.statusCode()).as("Keycloak accepts the password").isEqualTo(HttpStatus.FOUND.value());

        final var loggedIn = get(location(codeForTheCockpit), "text/html");
        assertThat(loggedIn.statusCode()).as("the cockpit finishes the login").isEqualTo(HttpStatus.FOUND.value());
        return loggedIn;
    }

    private Optional<HttpCookie> cookieOfTheCockpit() {
        return cookies.getCookieStore().getCookies().stream()
                .filter(cookie -> cookie.getName().equals(COOKIE_OF_THE_COCKPIT))
                .findFirst();
    }

    private static URI cockpit(final String path) {
        return URI.create("http://localhost:" + port + path);
    }

    private static URI location(final HttpResponse<String> redirect) {
        final var target = redirect.headers().firstValue(HttpHeaders.LOCATION)
                .orElseThrow(() -> new AssertionError("no redirect from " + redirect.uri() + ", but " + redirect.statusCode()));
        return redirect.uri().resolve(target);
    }

    private HttpResponse<String> get(final URI uri, final String accept) {
        return send(browser, HttpRequest.newBuilder(uri).header(HttpHeaders.ACCEPT, accept).GET().build());
    }

    private static HttpResponse<String> send(final HttpClient client, final HttpRequest request) {
        try {
            return client.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (IOException failed) {
            throw new IllegalStateException("The request to " + request.uri() + " failed", failed);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("The request to " + request.uri() + " was interrupted", interrupted);
        }
    }

}
