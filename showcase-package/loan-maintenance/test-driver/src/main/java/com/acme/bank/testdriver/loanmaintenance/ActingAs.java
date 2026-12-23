package com.acme.bank.testdriver.loanmaintenance;

import java.io.IOException;
import java.util.function.Supplier;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpRequest;
import org.springframework.http.client.ClientHttpRequestExecution;
import org.springframework.http.client.ClientHttpRequestInterceptor;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * The user the driver plays. The module checks who sent a request: it asks the cockpit, with the
 * cookie of the login. So the driver calls the API of the module with the cookie of a user who is
 * logged in at the cockpit, as the form in the browser does. It does not log anybody in.
 *
 * <p>
 * The dev shell passes the cookie of the user who works in it, and a test passes the cookie of
 * the user it logged in at the simulated cockpit. The cookie belongs to the thread of the
 * scenario, and {@link ProcessDriver} removes it when the scenario ends.
 * </p>
 */
@Component
public class ActingAs implements ClientHttpRequestInterceptor {

  private static final ThreadLocal<String> COOKIE = new ThreadLocal<>();

  @Autowired
  private Logins logins;

  /**
   * Plays the user with this cookie until {@link #nobody()} is called on this thread.
   *
   * @param cookie The {@code Cookie} header of the user's login, or {@code null} for nobody.
   */
  void use(
      final String cookie) {

    COOKIE.set(cookie);

  }

  /**
   * Does what the user does, as the user, where the simulated cockpit can log the user in. Without
   * one, the user of the dev shell does it, and the module refuses what that user may not do.
   *
   * @param user   The user name of the person the step plays, for example the back office clerk.
   * @param action What the person does.
   * @param <T>    What it answers.
   * @return The answer.
   */
  <T> T as(
      final String user,
      final Supplier<T> action) {

    final var caller = COOKIE.get();
    COOKIE.set(logins
        .cookieOf(user)
        .orElse(caller));
    try {
      return action.get();
    } finally {
      if (caller == null) {
        COOKIE.remove();
      } else {
        COOKIE.set(caller);
      }
    }

  }

  /**
   * Does what the user does as the one who started the scenario. Nobody started it, the user of
   * this name does it: the advisor of a demo point is the person who clicks, or alice.
   *
   * @param defaultUser The user name which plays the person if the caller sent no cookie.
   * @param action      What the person does.
   * @param <T>         What it answers.
   * @return The answer.
   */
  <T> T asCaller(
      final String defaultUser,
      final Supplier<T> action) {

    return (COOKIE.get() != null)
        ? action.get()
        : as(defaultUser, action);

  }

  /**
   * As {@link #as(String, Supplier)}, for an action which answers nothing.
   *
   * @param user   The user name of the person the step plays.
   * @param action What the person does.
   */
  void doAs(
      final String user,
      final Runnable action) {

    as(user, () -> {
      action.run();
      return null;
    });

  }

  /**
   * As {@link #asCaller(String, Supplier)}, for an action which answers nothing.
   *
   * @param defaultUser The user name which plays the person if the caller sent no cookie.
   * @param action      What the person does.
   */
  void doAsCaller(
      final String defaultUser,
      final Runnable action) {

    asCaller(defaultUser, () -> {
      action.run();
      return null;
    });

  }

  /** Plays nobody any more. */
  void nobody() {

    COOKIE.remove();

  }

  @Override
  public ClientHttpResponse intercept(
      final HttpRequest request,
      final byte[] body,
      final ClientHttpRequestExecution execution) throws IOException {

    final var cookie = COOKIE.get();
    if (cookie != null) {
      request
          .getHeaders()
          .set(HttpHeaders.COOKIE, cookie);
    }
    return execution.execute(request, body);

  }

}
