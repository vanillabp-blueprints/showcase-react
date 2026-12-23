package com.acme.bank.application;

import java.io.File;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.time.Duration;
import java.util.concurrent.TimeUnit;

import org.awaitility.Awaitility;

/**
 * The Business Cockpit the tests report to and log in at: Keycloak, MongoDB and Mailpit from the
 * docker compose file of the cockpit's backend, and the cockpit itself with its profile
 * {@code local}. A stack which already answers is used as it is, and left alone. Otherwise the
 * tests start it and stop what they started when the build ends.
 */
final class CockpitStack {

  static final String COCKPIT = "http://localhost:8080";

  static final String KEYCLOAK = "http://localhost:8180";

  private static final String LOGIN_ADDRESS = COCKPIT + "/oauth2/authorization/keycloak";

  private static final String REALM_ADDRESS = KEYCLOAK + "/realms/business-cockpit/.well-known/openid-configuration";

  private static boolean ready;

  private CockpitStack() {

  }

  /**
   * Makes sure the stack runs, starting what is missing.
   */
  static synchronized void ensureRunning() {

    if (ready) {
      return;
    }
    if (!answers(LOGIN_ADDRESS)) {
      start();
    }
    ready = true;

  }

  private static void start() {

    final var backend = new File(System.getProperty("cockpit.backend.folder", "../../business-cockpit-backend"));
    if (!backend.isDirectory()) {
      throw new IllegalStateException("The folder of the cockpit's backend is not there: "
          + backend.getAbsolutePath()
          + ". Set the system property cockpit.backend.folder.");
    }
    final var startedByUs = !answers(REALM_ADDRESS);
    if (startedByUs) {
      run(backend, "docker", "compose", "up", "-d", "--wait");
      waitFor("Keycloak", REALM_ADDRESS, Duration.ofMinutes(3));
    }
    final var log = Path.of("target", "cockpit.log").toFile();
    final Process cockpit;
    try {
      cockpit = new ProcessBuilder("mvn", "-o", "-B", "-ntp", "spring-boot:run", "-pl", "application",
          "-Dspring-boot.run.profiles=local")
              .directory(backend)
              .redirectErrorStream(true)
              .redirectOutput(log)
              .start();
    } catch (IOException e) {
      throw new IllegalStateException("The cockpit does not start", e);
    }
    Runtime.getRuntime().addShutdownHook(new Thread(() -> {
      final var started = cockpit.descendants().toList();
      started.forEach(ProcessHandle::destroy);
      cockpit.destroy();
      started.forEach(CockpitStack::endOrKill);
      if (startedByUs) {
        try {
          run(backend, "docker", "compose", "down");
        } catch (RuntimeException e) {
          System.err.println("The stack of the cockpit did not stop: " + e.getMessage());
        }
      }
    }));
    waitFor("the Business Cockpit (see " + log + ")", LOGIN_ADDRESS, Duration.ofMinutes(3));

  }

  private static void endOrKill(
      final ProcessHandle process) {

    try {
      process.onExit().get(20, TimeUnit.SECONDS);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    } catch (java.util.concurrent.ExecutionException | java.util.concurrent.TimeoutException e) {
      process.destroyForcibly();
    }

  }

  private static void run(
      final File folder,
      final String... command) {

    try {
      final var process = new ProcessBuilder(command)
          .directory(folder)
          .redirectErrorStream(true)
          .redirectOutput(ProcessBuilder.Redirect.DISCARD)
          .start();
      if (!process.waitFor(5, TimeUnit.MINUTES) || process.exitValue() != 0) {
        throw new IllegalStateException("The command failed: " + String.join(" ", command));
      }
    } catch (IOException e) {
      throw new IllegalStateException("The command does not run: " + String.join(" ", command), e);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new IllegalStateException("Interrupted: " + String.join(" ", command), e);
    }

  }

  private static void waitFor(
      final String what,
      final String address,
      final Duration timeout) {

    Awaitility
        .await("the answer of " + what)
        .atMost(timeout)
        .pollInterval(Duration.ofSeconds(2))
        .until(() -> answers(address));

  }

  private static boolean answers(
      final String address) {

    try {
      final var client = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NEVER).build();
      final var response = client.send(
          HttpRequest.newBuilder(URI.create(address)).timeout(Duration.ofSeconds(3)).GET().build(),
          HttpResponse.BodyHandlers.discarding());
      return response.statusCode() < 500;
    } catch (IOException e) {
      return false;
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      return false;
    }

  }

}
