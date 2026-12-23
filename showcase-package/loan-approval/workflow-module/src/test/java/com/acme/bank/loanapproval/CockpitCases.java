package com.acme.bank.loanapproval;

import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Predicate;

import org.awaitility.core.ConditionTimeoutException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import io.vanillabp.cockpit.devshell.simulator.api.client.SimulatorApi;
import io.vanillabp.cockpit.devshell.simulator.api.client.model.VisibleWorkflowModule;
import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;
import io.vanillabp.cockpit.gui.api.v1.client.model.Workflow;
import io.vanillabp.cockpit.gui.api.v1.client.model.WorkflowRetrieveMode;
import io.vanillabp.cockpit.gui.api.v1.client.model.WorkflowsRequest;

/**
 * What the cockpit knows, read the way a user interface of the cockpit reads it. The cockpit of
 * the tests is the simulator, which takes the reports of the cockpit adapter and serves them
 * back. A report arrives a moment after the event which caused it, so every read waits.
 */
final class CockpitCases {

  private static final Duration TIMEOUT = Duration.ofMinutes(1);

  private CockpitCases() {
  }

  /**
   * Waits until the cockpit lists the case of a loan request and the condition holds.
   *
   * @param workflowlist  The client of the official GUI API of the simulator.
   * @param businessId    The number of the loan request, which is the business id of the case.
   * @param condition     What the cockpit is expected to know about the case.
   * @return The case as the cockpit lists it.
   */
  static Workflow awaitCase(
      final OfficialWorkflowlistApi workflowlist,
      final String businessId,
      final Predicate<Workflow> condition) {

    final var lastSeen = new AtomicReference<Optional<Workflow>>(Optional.empty());
    try {
      await()
          .atMost(TIMEOUT)
          .pollDelay(Duration.ZERO)
          .pollInterval(Duration.ofMillis(200))
          .until(() -> {
            final var found = caseOf(workflowlist, businessId);
            lastSeen.set(found);
            return found
                .filter(condition)
                .isPresent();
          });
    } catch (ConditionTimeoutException e) {
      throw new AssertionError("The cockpit did not get the expected report of case '" + businessId + "' within "
          + TIMEOUT + ". Last seen: " + lastSeen.get(), e);
    }
    return lastSeen
        .get()
        .orElseThrow();

  }

  /**
   * The ids of the workflow modules the cockpit lists for a user. The simulator applies the rule
   * of the cockpit: a module is listed only for the members of the groups it registered with.
   *
   * @param simulator The address of the simulator.
   * @param user      The user name, as the simulator knows it.
   * @return The ids of the modules.
   */
  static List<String> modulesSeenBy(
      final String simulator,
      final String user) {

    final var api = HttpServiceProxyFactory
        .builderFor(RestClientAdapter.create(RestClient.create(simulator)))
        .build()
        .createClient(SimulatorApi.class);
    return api
        .getWorkflowModulesOfUser(user)
        .getBody()
        .getModules()
        .stream()
        .map(VisibleWorkflowModule::getId)
        .toList();

  }

  private static Optional<Workflow> caseOf(
      final OfficialWorkflowlistApi workflowlist,
      final String businessId) {

    final var page = workflowlist
        .getWorkflows(new WorkflowsRequest()
            .mode(WorkflowRetrieveMode.ALL)
            .businessIds(List.of(businessId))
            .pageNumber(0)
            .pageSize(10), null, null)
        .getBody();
    return (page == null) || (page.getWorkflows() == null)
        ? Optional.empty()
        : page
            .getWorkflows()
            .stream()
            .findFirst();

  }

}
