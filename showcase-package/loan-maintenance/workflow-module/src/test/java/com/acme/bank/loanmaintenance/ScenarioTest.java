package com.acme.bank.loanmaintenance;

import static com.acme.bank.loanmaintenance.SimulatorTestApi.simulator;

import java.io.IOException;
import java.net.ServerSocket;

import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import com.acme.bank.WorkflowModuleTest;

import io.vanillabp.integration.test.utils.SuppressOutputExtension;

/**
 * Base class of the integration tests of the module: one application for all of them, with every
 * system around it, the Business Cockpit included, being the simulator.
 */
// The output of a test is shown only if it fails, together with what the simulator logged
// meanwhile. So the suppression comes first, and above @SpringBootTest, because that registers
// an extension of its own and what starts before the suppression prints to the build output.
// See SimulatorExtension for why the order matters.
@ExtendWith(SuppressOutputExtension.class)
@SuppressOutputExtension.SuppressBackgroundOutput
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.DEFINED_PORT)
@ExtendWith(SimulatorExtension.class)
public abstract class ScenarioTest extends WorkflowModuleTest {

  protected static final int PORT = freePort();

  @DynamicPropertySource
  static void everySystemIsTheSimulator(
      final DynamicPropertyRegistry properties) {

    final var simulator = simulator().baseUrl();
    properties.add("server.port", () -> PORT);
    properties.add("vanillabp.cockpit.rest.base-url", () -> simulator);
    // The client of the cockpit's library, with the keys where Spring Boot looks for them. The
    // simulator answers the cockpit below a prefix of its own, and the client adds /gui/api/v1.
    properties.add("spring.http.serviceclient.official-gui-api.base-url", () -> simulator + "/official-api");
    properties.add("vanillabp.workflow-modules.loan-maintenance.cockpit.workflow-module-uri", () -> "http://localhost:" + PORT + "/loan-maintenance");
    properties.add("correspondence.client.base-url", () -> simulator + "/correspondence");
    properties.add("loan-maintenance-gui-api.client.base-url", () -> "http://localhost:" + PORT);

  }

  private static int freePort() {

    try (var socket = new ServerSocket(0)) {
      return socket.getLocalPort();
    } catch (IOException e) {
      throw new IllegalStateException("No free port for the application under test", e);
    }

  }

}
