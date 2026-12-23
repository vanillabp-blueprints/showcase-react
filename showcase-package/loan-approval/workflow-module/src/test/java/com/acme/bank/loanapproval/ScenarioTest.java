package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;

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
    properties.add("vanillabp.workflow-modules.loan-approval.cockpit.workflow-module-uri", () -> "http://localhost:" + PORT + "/loan-approval");
    properties.add("core-banking.client.base-url", () -> simulator + "/core-banking");
    properties.add("credit-agency.client.base-url", () -> simulator + "/credit-agency");
    // The address the simulated agency calls with a score: this application.
    properties.add("credit-agency.callback-url", () -> "http://localhost:" + PORT + "/callbacks/credit-agency/");
    properties.add("partner-bank.client.base-url", () -> simulator + "/partner-bank");
    // The address the simulated partner banks call with an offer or a refusal: this application.
    properties.add("partner-bank.callback-url", () -> "http://localhost:" + PORT + "/callbacks/partner-bank/");
    properties.add("e-signature.client.base-url", () -> simulator + "/e-signature");
    // The address the simulated e-signature service calls when the customer signs: this application.
    properties.add("e-signature.callback-url", () -> "http://localhost:" + PORT + "/callbacks/e-signature/");
    properties.add("correspondence.client.base-url", () -> simulator + "/correspondence");
    properties.add("loan-approval-gui-api.client.base-url", () -> "http://localhost:" + PORT);
    // The process driver logs in the people it plays at the simulated cockpit, and asks the simulator to let treasury publish.
    properties.add("process-driver.login-url", () -> simulator);
    properties.add("process-driver.simulator-url", () -> simulator);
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
