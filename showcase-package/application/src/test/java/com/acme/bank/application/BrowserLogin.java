package com.acme.bank.application;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.springframework.web.util.HtmlUtils;

/**
 * A person at a browser who logs in at the cockpit with the user and the password of Keycloak,
 * through the login of the cockpit ({@code /oauth2/authorization/keycloak}). What the cockpit
 * knows of the person afterwards is a session cookie.
 */
final class BrowserLogin {

  private static final Pattern FORM_ACTION = Pattern.compile("<form[^>]*action=\"([^\"]+)\"");

  // A browser keeps the cookies by name for the host, whatever the port; the cockpit and Keycloak
  // run on localhost. The cookie handler of the JDK does not accept the cookies of a host without
  // a dot, so the jar is kept here.
  private final Map<String, String> cookies = new LinkedHashMap<>();

  private final HttpClient browser = HttpClient
      .newBuilder()
      .followRedirects(HttpClient.Redirect.NEVER)
      .build();

  /**
   * Logs in. The user's password is the user's name, like for every test user.
   *
   * @param user The name of the test user.
   * @return The cookie header the browser sends to the cockpit from now on.
   */
  static String cookieOf(
      final String user) {

    final var login = new BrowserLogin();
    login.logIn(user);
    return login.cookieHeader();

  }

  private String cookieHeader() {

    return cookies
        .entrySet()
        .stream()
        .map(cookie -> cookie.getKey() + "=" + cookie.getValue())
        .collect(Collectors.joining("; "));

  }

  private void logIn(
      final String user) {

    var loginPage = get(URI.create(CockpitStack.COCKPIT + "/oauth2/authorization/keycloak"));
    // The cockpit sends the browser to Keycloak, which shows the form.
    loginPage = get(redirectOf(loginPage));
    final var form = FORM_ACTION.matcher(loginPage.body());
    if (!form.find()) {
      throw new IllegalStateException("Keycloak shows no login form: " + loginPage.body());
    }
    final var answer = post(
        URI.create(HtmlUtils.htmlUnescape(form.group(1))),
        "username=" + encode(user) + "&password=" + encode(user));
    if (answer.statusCode() != 302) {
      throw new IllegalStateException("Keycloak refused the login of " + user + " (" + answer.statusCode() + ")");
    }
    // Keycloak sends the browser back to the cockpit with a code, and the cockpit opens the session.
    var next = answer;
    while (next.statusCode() == 302) {
      next = get(redirectOf(next));
    }

  }

  private HttpResponse<String> get(
      final URI address) {

    return send(HttpRequest.newBuilder(address).GET().build());

  }

  private HttpResponse<String> post(
      final URI address,
      final String form) {

    return send(HttpRequest
        .newBuilder(address)
        .header("Content-Type", "application/x-www-form-urlencoded")
        .POST(HttpRequest.BodyPublishers.ofString(form))
        .build());

  }

  private HttpResponse<String> send(
      final HttpRequest request) {

    try {
      final var withCookies = HttpRequest.newBuilder(request, (name, value) -> true);
      if (!cookies.isEmpty()) {
        withCookies.header("Cookie", cookieHeader());
      }
      final var response = browser.send(withCookies.build(), HttpResponse.BodyHandlers.ofString());
      response.headers().allValues("Set-Cookie").forEach(this::keep);
      return response;
    } catch (IOException e) {
      throw new IllegalStateException("The browser does not reach " + request.uri(), e);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new IllegalStateException("Interrupted at " + request.uri(), e);
    }

  }

  private void keep(
      final String setCookie) {

    final var parts = setCookie.split(";");
    final var pair = parts[0].split("=", 2);
    final var gone = pair.length < 2
        || pair[1].isEmpty()
        || setCookie.toLowerCase().contains("max-age=0");
    if (gone) {
      cookies.remove(pair[0].trim());
    } else {
      cookies.put(pair[0].trim(), pair[1].trim());
    }

  }

  // A redirect may name a path only, as the cockpit does after the login. A browser reads it
  // relative to the address it asked, and so does this one.
  private static URI redirectOf(
      final HttpResponse<?> response) {

    return response
        .headers()
        .firstValue("Location")
        .map(response.uri()::resolve)
        .orElseThrow(() -> new IllegalStateException("No redirect from " + response.uri()));

  }

  private static String encode(
      final String value) {

    return URLEncoder.encode(value, StandardCharsets.UTF_8);

  }

}
