package com.acme.cockpit;

import static com.acme.cockpit.Browser.location;
import static com.acme.cockpit.CockpitWithKeycloak.cockpit;
import static org.assertj.core.api.Assertions.assertThat;

import io.vanillabp.integration.test.utils.SuppressOutputExtension;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.time.Duration;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;

/**
 * A person logs in at the Keycloak of {@code keycloak/realm.json} and comes back with the cookie of
 * the cockpit. The test walks the redirects one by one, the way a browser does, and fills in the
 * login form of Keycloak.
 */
@ExtendWith(SuppressOutputExtension.class)
@SuppressOutputExtension.SuppressBackgroundOutput
class LoginIT {

    /** A test user of the realm, in the group LOAN_OFFICERS. */
    private static final String USER = "officer";

    private static final String PASSWORD = "officer";

    /** An endpoint of the library which answers a user who is logged in, and nobody else. */
    private static final String NEEDS_A_LOGIN = "/gui/api/v1/app/current-user/group-hierarchy";

    /** Sends only what a request names itself. */
    private static final HttpClient WITHOUT_COOKIES = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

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
    void BE_008_the_gui_api_answers_401_without_a_login_and_no_redirect() {
        final var groupHierarchy = browser.get(cockpit(NEEDS_A_LOGIN), "application/json");

        assertThat(groupHierarchy.statusCode()).isEqualTo(HttpStatus.UNAUTHORIZED.value());
        assertThat(groupHierarchy.headers().firstValue(HttpHeaders.LOCATION)).isEmpty();
    }

    @Test
    void BE_005_the_open_paths_answer_without_a_login_and_the_settings_stay_closed() {
        assertThat(browser.get(cockpit("/gui/api/v1/app/info"), "application/json").statusCode())
                .as("the information about the application").isEqualTo(HttpStatus.OK.value());
        final var nobody = browser.get(cockpit("/gui/api/v1/app/current-user"), "application/json");
        assertThat(nobody.statusCode()).as("the current user").isEqualTo(HttpStatus.OK.value());
        assertThat(nobody.body()).as("the current user").isEmpty();

        assertThat(browser.get(cockpit("/gui/api/v1/app/current-user/settings/bc:theme"), "application/json").statusCode())
                .as("a setting of the user").isEqualTo(HttpStatus.UNAUTHORIZED.value());
    }

    @Test
    void BE_007_a_page_without_a_login_goes_to_keycloak_and_comes_back_with_the_cookie_of_the_cockpit() {
        final var page = browser.get(cockpit("/tasks"), "text/html");
        assertThat(page.statusCode()).isEqualTo(HttpStatus.FOUND.value());
        final var startOfTheLogin = location(page);
        assertThat(startOfTheLogin.getPath()).isEqualTo("/oauth2/authorization/keycloak");

        final var toKeycloak = browser.get(startOfTheLogin, "text/html");
        assertThat(toKeycloak.statusCode()).isEqualTo(HttpStatus.FOUND.value());
        final var authorization = location(toKeycloak);
        assertThat(authorization.toString()).startsWith(CockpitWithKeycloak.keycloak("/realms/business-cockpit/"));
        assertThat(authorization.getQuery()).contains("code_challenge_method=S256");

        final var backAtTheCockpit = browser.fillInTheLoginForm(authorization, USER, PASSWORD);
        assertThat(location(backAtTheCockpit).getPath()).isEqualTo("/tasks");
        assertThat(browser.cookie("bc")).isPresent();

        final var currentUser = browser.get(cockpit("/gui/api/v1/app/current-user"), "application/json");
        assertThat(currentUser.statusCode()).isEqualTo(HttpStatus.OK.value());
        // the id is preferred_username, and the group comes from the user directory
        assertThat(currentUser.body())
                .containsPattern("\"id\"\\s*:\\s*\"" + USER + "\"")
                .contains("\"LOAN_OFFICERS\"");
        assertThat(browser.get(cockpit(NEEDS_A_LOGIN), "application/json").statusCode())
                .isEqualTo(HttpStatus.OK.value());
    }

    @Test
    void BE_010_the_token_counts_in_the_cookie_only_and_never_in_the_authorization_header() {
        browser.logIn(USER, PASSWORD);
        final var token = browser.cookie("bc").orElseThrow().getValue();

        // the same token, but without the cookie
        final var withTheHeader = Browser.send(WITHOUT_COOKIES, HttpRequest.newBuilder(cockpit(NEEDS_A_LOGIN))
                .header(HttpHeaders.ACCEPT, "application/json")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .GET()
                .build());

        assertThat(withTheHeader.statusCode()).isEqualTo(HttpStatus.UNAUTHORIZED.value());
    }

    @Test
    void BE_005_a_user_of_the_cockpit_gets_no_actuator_endpoint() {
        browser.logIn(USER, PASSWORD);

        assertThat(browser.get(cockpit("/actuator/env"), "application/json").statusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED.value());
    }

}
