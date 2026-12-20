package com.acme.bank.testdriver.loanapproval;

import java.math.BigDecimal;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.loanapproval.api.client.LoanApprovalApi;
import com.acme.bank.loanapproval.api.client.model.ApprovalDecision;
import com.acme.bank.loanapproval.api.client.model.ApproveLoanInput;
import com.acme.bank.loanapproval.api.client.model.AssessRiskInput;
import com.acme.bank.loanapproval.api.client.model.CallCustomerInput;
import com.acme.bank.loanapproval.api.client.model.CheckContractInput;
import com.acme.bank.loanapproval.api.client.model.CheckDocumentInput;
import com.acme.bank.loanapproval.api.client.model.DocumentDecision;
import com.acme.bank.loanapproval.api.client.model.LoanRequest;
import com.acme.bank.loanapproval.api.client.model.LoanRequestCase;
import com.acme.bank.loanapproval.api.client.model.RejectionReason;
import com.acme.bank.loanapproval.api.client.model.Recommendation;
import com.acme.bank.simulator.testapi.client.TreasuryApi;
import com.acme.bank.testdriver.loanapproval.config.ProcessDriverProperties;

/**
 * The stages a loan request goes through, each done as the person of the process does it: the
 * advisor requests and calls, the back office checks documents and the contract, the risk team
 * assesses, an approver decides, and treasury publishes the rates. A step of a demo point is a few
 * of these stages one after the other. Every stage waits until the API of the module shows its
 * result, so the next one starts on a case which is ready for it.
 */
@Component
public class LoanJourney {

  /** The advisor, if nobody who clicks is named. */
  private static final String ADVISOR = "alice";

  private static final String BACK_OFFICE = "frank";

  private static final String RISK_TEAM = "bob";

  /** A member of the approvers who is not the one who assessed: the approval needs four eyes. */
  private static final String APPROVER = "dave";

  @Autowired
  private LoanApprovalApi loanApproval;

  @Autowired
  private ActingAs actingAs;

  @Autowired
  private Waiting waiting;

  @Autowired
  private OpenCall openCall;

  @Autowired
  private ProcessDriverProperties properties;

  /** The address of the module itself, which treasury calls with a publication. */
  @Value("${loan-approval-gui-api.client.base-url:}")
  private String applicationUrl;

  /**
   * An advisor requests a loan: the driver does what the form of the button does.
   *
   * @param scenario  Where the case is; it learns the number and the open call.
   * @param applicant The customer who asks.
   */
  void requestLoan(
      final Scenario scenario,
      final Applicant applicant) {

    final var requested = actingAs.asCaller(ADVISOR, () -> loanApproval.requestLoan(new LoanRequest(
        ADVISOR,
        applicant.customerNumber(),
        applicant.amount(),
        60,
        "A new kitchen",
        applicant.documents())));

    scenario.setCaseId(requested.loanRequestNumber());
    scenario.setUserTaskId(actingAs.asCaller(ADVISOR, () -> openCall.awaitTaskOf(scenario)));

  }

  /**
   * The advisor called the customer, who agrees to the credit check.
   *
   * @param scenario Where the case is; nothing waits for a person afterwards.
   */
  void confirmCall(
      final Scenario scenario) {

    actingAs.doAsCaller(ADVISOR, () -> loanApproval.completeCallCustomer(
        scenario.getCaseId(),
        scenario.getUserTaskId(),
        new CallCustomerInput(true)));
    scenario.setUserTaskId(null);

  }

  /**
   * Waits until every document has its task "Check document". The open task of the scenario is one
   * of them.
   *
   * @param scenario  Where the case is.
   * @param applicant The customer, who handed in the documents.
   */
  void awaitDocumentTasks(
      final Scenario scenario,
      final Applicant applicant) {

    final var documents = applicant.documents().size();
    final var open = waiting.until(
        scenario,
        documents + " tasks 'Check document'",
        () -> actingAs.asCaller(ADVISOR, () -> loanApproval.openCheckDocuments(scenario.getCaseId())),
        tasks -> tasks.size() == documents);
    scenario.setUserTaskId(open
        .getFirst()
        .taskId());

  }

  /**
   * The back office checks every document. One of them is rejected if the scenario says so, which
   * lets the case wait for the missing document.
   *
   * @param scenario     Where the case is.
   * @param rejectOneOf  Whether the first document is rejected.
   */
  void checkDocuments(
      final Scenario scenario,
      final boolean rejectOneOf) {

    final var tasks = actingAs.as(BACK_OFFICE, () -> loanApproval.openCheckDocuments(scenario.getCaseId()));
    var first = true;
    for (final var task : tasks) {
      final var input = (rejectOneOf && first)
          ? new CheckDocumentInput(DocumentDecision.REJECT, RejectionReason.EXPIRED, "Valid until June")
          : new CheckDocumentInput(DocumentDecision.ACCEPT, null, null);
      actingAs.doAs(BACK_OFFICE, () -> loanApproval.completeCheckDocument(scenario.getCaseId(), task.taskId(), input));
      first = false;
    }
    scenario.setUserTaskId(null);

  }

  /**
   * The loan request waits for what the status says, as the advisor sees it on the case page.
   *
   * @param scenario Where the case is.
   * @param status   The English text of the status.
   */
  void awaitStatus(
      final Scenario scenario,
      final String status) {

    waiting.until(
        scenario,
        "the status '" + status + "'",
        () -> caseOf(scenario),
        shown -> status.equals(shown.status().en()));
    scenario.setUserTaskId(null);

  }

  /**
   * The case page of the loan request, as the advisor sees it.
   *
   * @param scenario Where the case is.
   * @return What the page shows.
   */
  LoanRequestCase caseOf(
      final Scenario scenario) {

    return actingAs.asCaller(ADVISOR, () -> loanApproval.getLoanRequestCase(scenario.getCaseId()));

  }

  /**
   * The credit check of the loan request is a case of its own, and the manual rating waits there.
   * The scenario names it from here on.
   *
   * @param scenario Where the case is; it learns the credit check and the open rating.
   */
  void awaitManualRating(
      final Scenario scenario) {

    final var creditCheck = waiting.until(
        scenario,
        "a credit check",
        () -> actingAs.asCaller(ADVISOR, () -> loanApproval.getCreditCheckOfLoanRequest(scenario.getCaseId())),
        reference -> reference.creditCheckNumber() != null);
    scenario.setCaseId(creditCheck.creditCheckNumber());
    scenario.setUserTaskId(waiting.until(
        scenario,
        "the user task 'Rate customer manually'",
        () -> actingAs.as(RISK_TEAM, () -> loanApproval.openRateManually(scenario.getCaseId())),
        task -> task.taskId() != null).taskId());

  }

  /**
   * The risk team has the task "Assess risk" open, once the credit check reported the score.
   *
   * @param scenario Where the case is.
   */
  void awaitRiskAssessment(
      final Scenario scenario) {

    scenario.setUserTaskId(waiting.until(
        scenario,
        "the user task 'Assess risk'",
        () -> actingAs.as(RISK_TEAM, () -> loanApproval.openAssessRisk(scenario.getCaseId())),
        task -> task.taskId() != null).taskId());

  }

  /** The risk team recommends to approve, with a collateral. */
  void assessRisk(
      final Scenario scenario) {

    awaitRiskAssessment(scenario);
    actingAs.doAs(RISK_TEAM, () -> loanApproval.completeAssessRisk(
        scenario.getCaseId(),
        scenario.getUserTaskId(),
        new AssessRiskInput(Recommendation.APPROVE, "A mortgage on the flat", "Stable income")));
    scenario.setUserTaskId(null);

  }

  /**
   * An approver, who did not assess, has the task "Approve loan" open.
   *
   * @param scenario Where the case is.
   */
  void awaitApproval(
      final Scenario scenario) {

    scenario.setUserTaskId(waiting.until(
        scenario,
        "the user task 'Approve loan'",
        () -> actingAs.as(APPROVER, () -> loanApproval.openApproveLoan(scenario.getCaseId())),
        task -> task.taskId() != null).taskId());

  }

  /** The approver approves. */
  void approve(
      final Scenario scenario) {

    awaitApproval(scenario);
    actingAs.doAs(APPROVER, () -> loanApproval.completeApproveLoan(
        scenario.getCaseId(),
        scenario.getUserTaskId(),
        new ApproveLoanInput(ApprovalDecision.APPROVE, null)));
    scenario.setUserTaskId(null);

  }

  /**
   * Treasury publishes the interest rates, through the simulator. Every loan request which waits
   * for the rates goes on, not only the one of the scenario.
   *
   * @param scenario Where the case is.
   */
  void publishInterestRates(
      final Scenario scenario) {

    if (!StringUtils.hasText(properties.getSimulatorUrl()) || !StringUtils.hasText(applicationUrl)) {
      throw new ProcessStateNotReachedException(
          scenario.getState(),
          "Treasury cannot publish: name the simulator in process-driver.simulator-url"
              + " and the module in loan-approval-gui-api.client.base-url");
    }
    final var answeredWith = HttpServiceProxyFactory
        .builderFor(RestClientAdapter.create(RestClient.create(properties.getSimulatorUrl())))
        .build()
        .createClient(TreasuryApi.class)
        .publishInterestRates(applicationUrl + "/api", "TR-DRIVER-" + System.nanoTime(), BigDecimal.ZERO)
        .answeredWith();
    if (answeredWith != 204) {
      throw new ProcessStateNotReachedException(
          scenario.getState(),
          "The loan service answered " + answeredWith + " to the publication of the interest rates");
    }

  }

  /**
   * The customer signed, and the back office has the task "Check contract" open.
   *
   * @param scenario Where the case is.
   */
  void awaitContractCheck(
      final Scenario scenario) {

    scenario.setUserTaskId(waiting.until(
        scenario,
        "the user task 'Check contract'",
        () -> actingAs.as(BACK_OFFICE, () -> loanApproval.openCheckContract(scenario.getCaseId())),
        task -> task.taskId() != null).taskId());

  }

  /** The back office checked the signature and the data, and the copies of the contract go out. */
  void checkContract(
      final Scenario scenario) {

    actingAs.doAs(BACK_OFFICE, () -> loanApproval.completeCheckContract(
        scenario.getCaseId(),
        scenario.getUserTaskId(),
        new CheckContractInput(true, true)));
    scenario.setUserTaskId(null);

  }

  /**
   * The loan waits for the end of the withdrawal period: the case page shows when it ends.
   *
   * @param scenario Where the case is.
   */
  void awaitWithdrawalPeriod(
      final Scenario scenario) {

    waiting.until(
        scenario,
        "a withdrawal period",
        () -> caseOf(scenario),
        shown -> shown.withdrawalPeriodEndsAt() != null);

  }

  /**
   * The loan was paid out: it has a loan account number.
   *
   * @param scenario Where the case is.
   */
  void awaitPayout(
      final Scenario scenario) {

    waiting.until(
        scenario,
        "a loan account number",
        () -> caseOf(scenario),
        shown -> shown.loanAccountNumber() != null);

  }

}
