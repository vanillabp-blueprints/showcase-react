package com.acme.cockpit;

import static com.acme.cockpit.Browser.location;
import static com.acme.cockpit.CockpitWithKeycloak.cockpit;
import static org.assertj.core.api.Assertions.assertThat;

import io.vanillabp.integration.test.utils.CapturedOutput;
import io.vanillabp.integration.test.utils.SuppressOutputExtension;
import java.io.IOException;
import java.io.InputStream;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Arrays;
import java.util.Map;
import java.util.stream.Collectors;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.http.HttpStatus;

/**
 * The logout ends the login in the cockpit and the session at Keycloak, so the next visit asks for
 * a new login. A browser that goes away from an open update stream leaves no error in the log.
 */
@ExtendWith(SuppressOutputExtension.class)
@SuppressOutputExtension.SuppressBackgroundOutput
class LogoutIT {

    private static final String USER = "jane";

    private static final String PASSWORD = "jane";

    /** Where the login keeps the ID token of Keycloak for the logout. */
    private static final String ID_TOKEN_COOKIE = "bc-id-token";

    /** The cockpit pings every open update stream at this interval, and a little more. */
    private static final Duration UNTIL_THE_NEXT_PING = Duration.ofSeconds(30);

    private final Browser browser = new Browser();

    @BeforeAll
    static void startKeycloakAndTheCockpit() {
        CockpitWithKeycloak.start();
    }

    @AfterAll
    static void stopEverything() {
        CockpitWithKeycloak.stop();
    }

    @Test
    void BE_032_the_login_keeps_the_id_token_in_a_cookie_of_its_own_for_the_logout_only() {
        browser.logIn(USER, PASSWORD);

        final var idToken = browser.cookie(ID_TOKEN_COOKIE).orElseThrow();
        assertThat(idToken.isHttpOnly()).isTrue();
        assertThat(idToken.getPath()).isEqualTo("/logout");
    }

    @Test
    void BE_032_the_logout_ends_the_session_at_keycloak_and_the_next_visit_asks_for_a_new_login() {
        browser.logIn(USER, PASSWORD);
        final var idToken = browser.cookie(ID_TOKEN_COOKIE).orElseThrow().getValue();

        final var logout = browser.get(cockpit("/logout"), "text/html");

        assertThat(logout.statusCode()).isEqualTo(HttpStatus.FOUND.value());
        final var endOfTheSession = location(logout);
        assertThat(endOfTheSession.toString())
                .startsWith(CockpitWithKeycloak.keycloak("/realms/business-cockpit/protocol/openid-connect/logout?"));
        assertThat(queryOf(endOfTheSession.getRawQuery()))
                .containsEntry("id_token_hint", idToken)
                .containsEntry("client_id", "business-cockpit")
                .containsEntry("post_logout_redirect_uri", cockpit("/").toString());
        assertThat(browser.cookie("bc")).isEmpty();
        assertThat(browser.cookie(ID_TOKEN_COOKIE)).isEmpty();
        assertThat(browser.get(cockpit("/gui/api/v1/app/current-user/group-hierarchy"), "application/json").statusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED.value());

        // Keycloak knows the hint and the address, so it asks nothing and sends the browser back
        final var backToTheStartPage = browser.get(endOfTheSession, "text/html");
        assertThat(backToTheStartPage.statusCode()).isEqualTo(HttpStatus.FOUND.value());
        assertThat(location(backToTheStartPage)).isEqualTo(cockpit("/"));

        // the start page goes to the login, and Keycloak shows its form instead of a new code
        var next = location(backToTheStartPage);
        for (var redirects = 0; redirects < 2; redirects++) {
            next = location(browser.get(next, "text/html"));
        }
        final var atKeycloak = browser.get(next, "text/html");
        assertThat(atKeycloak.statusCode()).isEqualTo(HttpStatus.OK.value());
        assertThat(atKeycloak.body()).contains("kc-form-login");
    }

    @Test
    void BE_033_BE_034_a_browser_that_leaves_an_open_update_stream_leaves_no_error_in_the_log(final CapturedOutput output)
            throws IOException, InterruptedException {
        browser.logIn(USER, PASSWORD);
        final var loginCookie = browser.cookie("bc").orElseThrow().getValue();

        try (var connection = new Socket("localhost", CockpitWithKeycloak.port())) {
            connection.getOutputStream().write(("GET /gui/api/v1/updates HTTP/1.1\r\n"
                    + "Host: localhost\r\n"
                    + "Accept: text/event-stream\r\n"
                    + "Cookie: bc=" + loginCookie + "\r\n"
                    + "\r\n").getBytes(StandardCharsets.US_ASCII));
            assertThat(readTheHead(connection.getInputStream())).startsWith("HTTP/1.1 200");
        }
        // the browser is gone; the next ping meets the closed connection
        Thread.sleep(UNTIL_THE_NEXT_PING);

        assertThat(output.getAllOfThisTest())
                .doesNotContain("AuthenticationCredentialsNotFoundException")
                .doesNotContain("Broken pipe")
                .doesNotContain("disconnected client")
                .doesNotContainPattern("(?m)^\\S+\\s+(ERROR|WARN) ");
    }

    private static String readTheHead(final InputStream answer) throws IOException {
        final var head = new StringBuilder();
        while (!head.toString().endsWith("\r\n\r\n")) {
            final var character = answer.read();
            if (character < 0) {
                break;
            }
            head.append((char) character);
        }
        return head.toString();
    }

    private static Map<String, String> queryOf(final String rawQuery) {
        return Arrays.stream(rawQuery.split("&"))
                .map(parameter -> parameter.split("=", 2))
                .collect(Collectors.toMap(
                        parameter -> URLDecoder.decode(parameter[0], StandardCharsets.UTF_8),
                        parameter -> URLDecoder.decode(parameter[1], StandardCharsets.UTF_8)));
    }

}
