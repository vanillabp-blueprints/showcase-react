package com.acme.bank.loanapproval;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.loanapproval.api.client.model.CaseAction;
import com.acme.bank.loanapproval.api.client.model.LoanRequestCase;
import com.acme.bank.loanmaintenance.model.AggregateRepository;
import com.acme.bank.loanmaintenance.model.ReviewStatus;
import com.acme.bank.processdriver.client.ProcessDriverApi;
import com.acme.bank.testdriver.loanapproval.ProcessDriver;
import com.acme.bank.testdriver.loanapproval.ProcessState;
import com.acme.bank.testdriver.loanapproval.Scenario;

/**
 * A tester brings a new, real loan request to each demo point of the requirement with one action.
 * The driver calls the API of the modules as the people of the process do, and the simulated
 * systems answer. Both workflow modules run in this application, because the loan at risk needs a
 * loan which was paid out and the review of the other module.
 */
@DisplayName("A tester brings a new loan request to any demo point with one action")
class DemoScenariosIT extends ScenarioTest {

  private static final Duration WITHIN_ONE_MINUTE = Duration.ofMinutes(1);

  @Autowired
  private ProcessDriver driver;

  @Autowired
  private com.acme.bank.testdriver.loanmaintenance.ProcessDriver maintenanceDriver;

  @Autowired
  private AggregateRepository reviews;

  /** The dev shell calls the driver with the cookie of the user who works in it. */
  private ProcessDriverApi devShellOf(
      final String user) {

    return HttpServiceProxyFactory
        .builderFor(RestClientAdapter.create(RestClient
            .builder()
            .baseUrl("http://localhost:" + PORT)
            .defaultHeader(HttpHeaders.COOKIE, CockpitUsers.cookieOf(user))
            .build()))
        .build()
        .createClient(ProcessDriverApi.class);

  }

  /** A review which runs holds its loans and stops the next requested one: every test starts clean. */
  @BeforeEach
  void noReviewRuns() {

    reviews
        .findAll()
        .stream()
        .filter(review -> review.getStatus() == ReviewStatus.RUNNING)
        .forEach(review -> {
          review.setStatus(ReviewStatus.FINISHED);
          reviews.save(review);
        });

  }

  /** Brings a new case to the state as the advisor alice and says how long that took. */
  private Scenario advanceTo(
      final ProcessState state) {

    final var start = Instant.now();
    final var scenario = driver.advanceTo(state, CockpitUsers.cookieOf("alice"));
    assertThat(Duration.between(start, Instant.now()))
        .as("AC-51: the case stands at the point within one minute")
        .isLessThan(WITHIN_ONE_MINUTE);
    assertThat(scenario.getState()).isEqualTo(state);
    assertThat(scenario.getCaseId()).isNotBlank();
    return scenario;

  }

  private static LoanRequestCase caseOf(
      final Scenario scenario) {

    return CockpitUsers
        .callingAs("alice", PORT)
        .getLoanRequestCase(scenario.getCaseId());

  }

  @Test
  @DisplayName("AC-51 scenario Call customer open: the task Call customer of a new case waits for the advisor")
  void callCustomerOpen() {

    final var scenario = advanceTo(ProcessState.LOAN_REQUESTED);

    assertThat(scenario.getCaseId()).matches("LR-[0-9]{4}-[0-9]{6}");
    assertThat(CockpitUsers
        .callingAs("alice", PORT)
        .openCallCustomer(scenario.getCaseId())
        .taskId()).isEqualTo(scenario.getUserTaskId());

  }

  @Test
  @DisplayName("AC-51 scenario Documents being checked: every document has its task Check document")
  void documentsBeingChecked() {

    final var scenario = advanceTo(ProcessState.DOCUMENTS_BEING_CHECKED);

    assertThat(CockpitUsers
        .callingAs("frank", PORT)
        .openCheckDocuments(scenario.getCaseId())).hasSize(3);

  }

  @Test
  @DisplayName("AC-51 scenario Waiting for missing documents: a document was rejected and the missing ones are waited for")
  void waitingForMissingDocuments() {

    final var scenario = advanceTo(ProcessState.WAITING_FOR_MISSING_DOCUMENTS);

    final var shown = caseOf(scenario);
    assertThat(shown.status().en()).isEqualTo("Waiting for documents");
    assertThat(shown.allowedActions()).contains(CaseAction.REGISTER_MISSING_DOCUMENTS);
    assertThat(CockpitUsers
        .callingAs("frank", PORT)
        .openCheckDocuments(scenario.getCaseId())).isEmpty();

  }

  @Test
  @DisplayName("AC-51 scenario Manual rating open: the credit check of a customer the agency never answers waits for the risk team")
  void manualRatingOpen() {

    final var scenario = advanceTo(ProcessState.MANUAL_RATING_OPEN);

    final var creditCheck = CockpitUsers
        .callingAs("bob", PORT)
        .getCreditCheckCase(scenario.getCaseId());
    assertThat(creditCheck.status().en()).isEqualTo("Manual rating");
    assertThat(CockpitUsers
        .callingAs("bob", PORT)
        .openRateManually(scenario.getCaseId())
        .taskId()).isEqualTo(scenario.getUserTaskId());

  }

  @Test
  @DisplayName("AC-51 scenario Risk assessment open: the risk class is HIGH and the task Assess risk waits for the risk team")
  void riskAssessmentOpen() {

    final var scenario = advanceTo(ProcessState.RISK_ASSESSMENT_OPEN);

    assertThat(caseOf(scenario).riskClass().en()).isEqualToIgnoringCase("HIGH");
    assertThat(CockpitUsers
        .callingAs("bob", PORT)
        .openAssessRisk(scenario.getCaseId())
        .taskId()).isEqualTo(scenario.getUserTaskId());

  }

  @Test
  @DisplayName("AC-51 scenario Approval open: the risk was assessed and the task Approve loan waits for an approver")
  void approvalOpen() {

    final var scenario = advanceTo(ProcessState.APPROVAL_OPEN);

    assertThat(caseOf(scenario).riskAssessment()).isNotNull();
    assertThat(CockpitUsers
        .callingAs("dave", PORT)
        .openApproveLoan(scenario.getCaseId())
        .taskId()).isEqualTo(scenario.getUserTaskId());

  }

  @Test
  @DisplayName("AC-51 scenario Waiting for partner banks: a very large loan is approved and the partner banks are asked")
  void waitingForPartnerBanks() {

    final var scenario = advanceTo(ProcessState.WAITING_FOR_PARTNER_BANKS);

    final var shown = caseOf(scenario);
    assertThat(shown.status().en()).isEqualTo("Waiting for partner banks");
    assertThat(shown.partnerAnswers()).hasSizeGreaterThanOrEqualTo(1);
    assertThat(shown.approval()).isNotNull();

  }

  @Test
  @DisplayName("AC-51 scenario Waiting for interest rates: the loan request waits until treasury publishes")
  void waitingForInterestRates() {

    final var scenario = advanceTo(ProcessState.WAITING_FOR_INTEREST_RATES);

    assertThat(caseOf(scenario).status().en()).isEqualTo("Waiting for interest rates");

  }

  @Test
  @DisplayName("AC-51 scenario Check contract open: the customer signed and the task Check contract waits for the back office")
  void checkContractOpen() {

    final var scenario = advanceTo(ProcessState.CHECK_CONTRACT_OPEN);

    final var shown = caseOf(scenario);
    assertThat(shown.status().en()).isEqualTo("Checking contract");
    assertThat(shown.signedOn()).isNotNull();
    assertThat(CockpitUsers
        .callingAs("frank", PORT)
        .openCheckContract(scenario.getCaseId())
        .taskId()).isEqualTo(scenario.getUserTaskId());

  }

  @Test
  @DisplayName("AC-51 scenario Withdrawal period: the contract copies are sent and the loan waits for the end of the period")
  void withdrawalPeriod() {

    final var scenario = advanceTo(ProcessState.WITHDRAWAL_PERIOD);

    assertThat(caseOf(scenario).withdrawalPeriodEndsAt()).isNotNull();
    assertThat(scenario.openUserTaskId()).isEmpty();

  }

  @Test
  @DisplayName("AC-51 scenario Loan at risk: a portfolio review waits for the risk team to assess the loan at risk")
  void loanAtRisk() {

    final var start = Instant.now();
    final var scenario = maintenanceDriver.advanceTo(
        com.acme.bank.testdriver.loanmaintenance.ProcessState.LOAN_AT_RISK,
        CockpitUsers.cookieOf("grace"));

    assertThat(Duration.between(start, Instant.now())).isLessThan(WITHIN_ONE_MINUTE);
    assertThat(scenario.getCaseId()).matches("PR-[0-9]{4}-[0-9]{6}");
    // Loans which other tests paid out may be in the review too, so several tasks can be open:
    // the one of the answer is one of them.
    assertThat(scenario.getUserTaskId()).isNotBlank();
    assertThat(CockpitUsers
        .callingMaintenanceAs("bob", PORT)
        .openAssessLoanAtRisk(scenario.getCaseId(), null)
        .taskId()).isNotBlank();

  }

  @Test
  @DisplayName("AC-51 the dev shell lists every scenario and brings a new case to one of them with a click")
  void theDevShellListsEveryScenario() {

    final var devShell = devShellOf("alice");

    assertThat(devShell.states()).contains(
        "LOAN_REQUESTED",
        "DOCUMENTS_BEING_CHECKED",
        "WAITING_FOR_MISSING_DOCUMENTS",
        "MANUAL_RATING_OPEN",
        "RISK_ASSESSMENT_OPEN",
        "APPROVAL_OPEN",
        "WAITING_FOR_PARTNER_BANKS",
        "WAITING_FOR_INTEREST_RATES",
        "CHECK_CONTRACT_OPEN",
        "WITHDRAWAL_PERIOD");
    final var reached = devShell.advanceTo("APPROVAL_OPEN");
    assertThat(reached.caseId()).matches("LR-[0-9]{4}-[0-9]{6}");
    assertThat(reached.userTaskId()).isNotBlank();

  }

  @Test
  @DisplayName("AC-51 every case is a new one: the same scenario twice gives two cases")
  void everyCaseIsNew() {

    final var first = advanceTo(ProcessState.LOAN_REQUESTED);
    final var second = advanceTo(ProcessState.LOAN_REQUESTED);

    assertThat(List.of(first.getCaseId(), second.getCaseId())).doesNotHaveDuplicates();

  }

  @Test
  @DisplayName("AC-51 a user who is no advisor cannot start the first step of a scenario")
  void aUserWhoIsNoAdvisorIsRefused() {

    assertThatThrownBy(() -> driver.advanceTo(ProcessState.LOAN_REQUESTED, CockpitUsers.cookieOf("john")))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);

  }

}
