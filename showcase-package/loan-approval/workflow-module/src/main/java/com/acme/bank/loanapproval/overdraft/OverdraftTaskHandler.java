package com.acme.bank.loanapproval.overdraft;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.acme.bank.loanapproval.CaseTitle;
import com.acme.bank.loanapproval.Groups;

import com.acme.bank.loanapproval.CaseSearchText;

import io.vanillabp.spi.cockpit.workflow.PrefilledWorkflowDetails;
import io.vanillabp.spi.cockpit.workflow.WorkflowDetails;
import io.vanillabp.spi.cockpit.workflow.WorkflowDetailsProvider;
import io.vanillabp.spi.service.BpmnProcess;
import io.vanillabp.spi.service.TaskParam;
import io.vanillabp.spi.service.WorkflowService;
import io.vanillabp.spi.service.WorkflowTask;

/**
 * Incoming half of the contact of the overdraft request with the BPMS: the process tells the
 * application what to do, and the cockpit adapter asks what the Business Cockpit shows about the
 * case. An overdraft request has no user task of its own, so there is no provider for tasks.
 *
 * <p>
 * There is no {@code @Transactional} here. VanillaBP loads the aggregate, runs the method and
 * saves the aggregate in one transaction it owns.
 * </p>
 *
 * @see <a href="https://github.com/vanillabp/spi-for-java/wiki/Wiring-a-task">Wire up a task</a>
 */
@Component
@WorkflowService(
    workflowAggregateClass = OverdraftRequest.class,
    bpmnProcess = @BpmnProcess(bpmnProcessId = "overdraft_request"))
public class OverdraftTaskHandler {

  /** The groups whose members see an overdraft request in the case list. */
  public static final List<String> GROUPS_WHO_SEE_AN_OVERDRAFT_REQUEST =
      List.of(Groups.ADVISORS, Groups.TEAM_LEADS, Groups.RISK_TEAM);

  /** The key of the customer's name in the details of a case. A column of the case list reads it. */
  public static final String CUSTOMER = "customer";

  /** The key of the requested limit in the details of a case. */
  public static final String REQUESTED_LIMIT = "requestedLimit";

  /** The key of the granted limit in the details of a case. It is there once a limit is granted. */
  public static final String GRANTED_LIMIT = "grantedLimit";

  /** The key of the status in the details of a case. */
  public static final String STATUS = "status";

  @Autowired
  private OverdraftService overdrafts;

  /**
   * The process reached "Request credit check": the overdraft request asks for a credit check, a
   * case of its own, and then waits for its result.
   *
   * @param overdraftRequest The overdraft request.
   */
  @WorkflowTask
  public void requestCreditCheck(
      final OverdraftRequest overdraftRequest) {

    overdrafts.requestCreditCheck(overdraftRequest);

  }

  /**
   * The process reached "Record granted limit", right after the decision table decided. What the
   * table decided arrives as the parameter {@code sharePercent}, which the input mapping of the
   * task brings into its scope.
   *
   * @param overdraftRequest The overdraft request.
   * @param sharePercent     The share of the requested limit, in percent.
   */
  @WorkflowTask
  public void recordGrantedLimit(
      final OverdraftRequest overdraftRequest,
      @TaskParam("sharePercent") final Integer sharePercent) {

    overdrafts.limitDecided(overdraftRequest, sharePercent);

  }

  /**
   * The process reached "Set limit in core banking".
   *
   * @param overdraftRequest The overdraft request with a granted limit.
   */
  @WorkflowTask
  public void setLimit(
      final OverdraftRequest overdraftRequest) {

    overdrafts.setLimit(overdraftRequest);

  }

  /**
   * The process reached "Send confirmation letter".
   *
   * @param overdraftRequest The overdraft request whose limit is set.
   */
  @WorkflowTask
  public void sendConfirmation(
      final OverdraftRequest overdraftRequest) {

    overdrafts.confirm(overdraftRequest);

  }

  /**
   * The process reached "Send rejection letter".
   *
   * @param overdraftRequest The overdraft request which is rejected.
   */
  @WorkflowTask
  public void sendRejection(
      final OverdraftRequest overdraftRequest) {

    overdrafts.reject(overdraftRequest);

  }

  /**
   * Says what the Business Cockpit shows about an overdraft request. The cockpit adapter calls it
   * for every report: when the case starts, changes and ends. The method only reads the aggregate.
   *
   * @param overdraftRequest The overdraft request.
   * @param details          What the cockpit adapter already knows about the case.
   * @return The details to report.
   */
  @WorkflowDetailsProvider
  public WorkflowDetails workflowDetails(
      final OverdraftRequest overdraftRequest,
      final PrefilledWorkflowDetails details) {

    details.setInitiator(overdraftRequest.getLastActionBy());
    details.setTitle(OverdraftTitle.of(overdraftRequest));
    details.setAccessibleToGroups(GROUPS_WHO_SEE_AN_OVERDRAFT_REQUEST);
    details.setDetailsFulltextSearch(CaseSearchText.withPhone(
        overdraftRequest.customerName(),
        overdraftRequest.getCustomerNumber(),
        overdraftRequest.getCustomerPhone(),
        overdraftRequest.getOverdraftRequestNumber()));

    final var columns = new HashMap<String, Object>();
    columns.put(CUSTOMER, overdraftRequest.customerName());
    columns.put(REQUESTED_LIMIT, CaseTitle.amountPerLanguage(overdraftRequest.getRequestedLimit()));
    if (overdraftRequest.getGrantedLimit() != null) {
      columns.put(GRANTED_LIMIT, CaseTitle.amountPerLanguage(overdraftRequest.getGrantedLimit()));
    }
    columns.put(STATUS, Map.of(
        "en", overdraftRequest.getStatus().english(),
        "de", overdraftRequest.getStatus().german()));
    details.setDetails(columns);

    return details;

  }

}
