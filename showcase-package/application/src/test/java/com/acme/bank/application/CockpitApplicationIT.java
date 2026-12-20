package com.acme.bank.application;

import java.io.IOException;
import java.net.ServerSocket;
import java.time.Duration;
import java.util.List;

import org.awaitility.Awaitility;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowModulesApi;
import io.vanillabp.integration.test.utils.SuppressOutputExtension;

/**
 * Base class of the tests of the whole application: it runs against the Business Cockpit on its
 * own, with its Keycloak, MongoDB and Mailpit ({@link CockpitStack}), and every simulated system
 * stays away because nothing here calls one yet.
 */
@ExtendWith(SuppressOutputExtension.class)
@SuppressOutputExtension.SuppressBackgroundOutput
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.DEFINED_PORT, classes = Application.class)
abstract class CockpitApplicationIT {

  private static final int PORT = freePort();

  /** Where the application under test answers. */
  protected static final String APPLICATION = "http://localhost:" + PORT;

  @DynamicPropertySource
  static void theApplicationRunsBesideTheCockpit(
      final DynamicPropertyRegistry properties) {

    CockpitStack.ensureRunning();
    properties.add("server.port", () -> PORT);
    for (final var module : List.of("loan-approval", "loan-maintenance")) {
      properties.add(
          "vanillabp.workflow-modules." + module + ".cockpit.workflow-module-uri",
          () -> "http://localhost:" + PORT + "/" + module);
    }

  }

  /**
   * The ids of the workflow modules the cockpit lists for a person who logged in.
   *
   * @param user The name of the test user.
   * @return The ids the cockpit offers this user.
   */
  protected static List<String> modulesListedFor(
      final String user) {

    final var modules = HttpServiceProxyFactory
        .builderFor(RestClientAdapter.create(RestClient
            .builder()
            .baseUrl(CockpitStack.COCKPIT + "/gui/api/v1")
            .defaultHeader(HttpHeaders.COOKIE, BrowserLogin.cookieOf(user))
            .build()))
        .build()
        .createClient(OfficialWorkflowModulesApi.class);
    return modules
        .getWorkflowModules()
        .getBody()
        .getModules()
        .stream()
        .map(module -> module.getId())
        .sorted()
        .toList();

  }

  /**
   * Waits until the cockpit lists the modules for a user: the modules report when they start.
   *
   * @param user The name of the test user.
   * @param expected The ids of the modules the user must see.
   */
  protected static void awaitModulesListedFor(
      final String user,
      final String... expected) {

    Awaitility
        .await("the modules the cockpit lists for " + user)
        .atMost(Duration.ofSeconds(60))
        .pollInterval(Duration.ofSeconds(1))
        .until(() -> modulesListedFor(user), listed -> listed.equals(List.of(expected)));

  }

  private static int freePort() {

    try (var socket = new ServerSocket(0)) {
      return socket.getLocalPort();
    } catch (IOException e) {
      throw new IllegalStateException("No free port for the application under test", e);
    }

  }

}
