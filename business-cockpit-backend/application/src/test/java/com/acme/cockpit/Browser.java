package com.acme.cockpit;

import static com.acme.cockpit.CockpitWithKeycloak.cockpit;
import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.net.CookieManager;
import java.net.HttpCookie;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;

/**
 * Keeps cookies like a browser and follows no redirect, so a test sees each one. It logs in at the
 * login form of Keycloak the way a person does.
 */
final class Browser {

    /** The address the login form of Keycloak sends the user name and the password to. */
    private static final Pattern ACTION_OF_THE_LOGIN_FORM = Pattern.compile("<form[^>]*id=\"kc-form-login\"[^>]*action=\"([^\"]*)\"");

    private final CookieManager cookies = new CookieManager();

    private final HttpClient client = HttpClient.newBuilder()
            .cookieHandler(cookies)
            .followRedirects(HttpClient.Redirect.NEVER)
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    /** Opens the start page and logs in at Keycloak. */
    void logIn(final String user, final String password) {
        var next = cockpit("/");
        // to the start of the login, and from there to Keycloak
        for (var redirects = 0; redirects < 2; redirects++) {
            next = location(get(next, "text/html"));
        }
        fillInTheLoginForm(next, user, password);
        assertThat(cookie("bc")).as("the login handed out the cookie of the cockpit").isPresent();
    }

    /** Shows the login form of Keycloak, fills it in and comes back to the cockpit. */
    HttpResponse<String> fillInTheLoginForm(final URI authorization, final String user, final String password) {
        final var loginForm = get(authorization, "text/html");
        assertThat(loginForm.statusCode()).as("Keycloak shows its login form").isEqualTo(HttpStatus.OK.value());
        final var action = ACTION_OF_THE_LOGIN_FORM.matcher(loginForm.body());
        assertThat(action.find()).as("the login form of Keycloak has an action").isTrue();

        final var credentials = "username=" + URLEncoder.encode(user, StandardCharsets.UTF_8)
                + "&password=" + URLEncoder.encode(password, StandardCharsets.UTF_8);
        final var codeForTheCockpit = send(HttpRequest.newBuilder(URI.create(action.group(1).replace("&amp;", "&")))
                .header(HttpHeaders.CONTENT_TYPE, "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(credentials))
                .build());
        assertThat(codeForTheCockpit.statusCode()).as("Keycloak accepts the password").isEqualTo(HttpStatus.FOUND.value());

        final var loggedIn = get(location(codeForTheCockpit), "text/html");
        assertThat(loggedIn.statusCode()).as("the cockpit finishes the login").isEqualTo(HttpStatus.FOUND.value());
        return loggedIn;
    }

    Optional<HttpCookie> cookie(final String name) {
        return cookies.getCookieStore().getCookies().stream()
                .filter(cookie -> cookie.getName().equals(name))
                .findFirst();
    }

    HttpResponse<String> get(final URI uri, final String accept) {
        return send(HttpRequest.newBuilder(uri).header(HttpHeaders.ACCEPT, accept).GET().build());
    }

    HttpResponse<String> send(final HttpRequest request) {
        return send(client, request);
    }

    static HttpResponse<String> send(final HttpClient client, final HttpRequest request) {
        try {
            return client.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (IOException failed) {
            throw new IllegalStateException("The request to " + request.uri() + " failed", failed);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("The request to " + request.uri() + " was interrupted", interrupted);
        }
    }

    static URI location(final HttpResponse<String> redirect) {
        final var target = redirect.headers().firstValue(HttpHeaders.LOCATION)
                .orElseThrow(() -> new AssertionError("no redirect from " + redirect.uri() + ", but " + redirect.statusCode()));
        return redirect.uri().resolve(target);
    }

}
