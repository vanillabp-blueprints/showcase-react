package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.loanapproval.api.client.LoanApprovalApi;
import com.acme.bank.loanapproval.api.client.model.ApprovalDecision;
import com.acme.bank.loanapproval.api.client.model.ApproveLoanInput;
import com.acme.bank.loanapproval.api.client.model.AssessRiskInput;
import com.acme.bank.loanapproval.api.client.model.OverdraftRequestInput;
import com.acme.bank.loanapproval.api.client.model.Recommendation;
import com.acme.bank.loanapproval.creditcheck.CreditCheckRepository;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.overdraft.OverdraftRequestRepository;

import io.vanillabp.cockpit.devshell.simulator.api.client.SimulatorApi;
import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("The cockpit finds cases by phone number, drafts stay private and earlier workers may still read a task")
class CockpitDetailsIT extends ScenarioTest {

  /** Jane Roe: the phone number of core banking is +43 1 5550 1001. */
  private static final String JANE_ROE = "C-100001";

  private static final String JANES_PHONE = "+43 1 5550 1001";

  /** Mark Medium: the score 520, so a MEDIUM loan goes to the risk team. */
  private static final String MARK_MEDIUM = "C-100007";

  private static final String ACCOUNT_OF_JANE = "AT611904300234573201";

  private static final String SECRET_DRAFT = "SECRET-DRAFT-NOTE";

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private CreditCheckRepository creditChecks;

  @Autowired
  private OverdraftRequestRepository overdrafts;

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  @Autowired
  private PlatformTransactionManager transactionManager;

  private StoredLoanRequests stored;

  private final SimulatorApi cockpitReports = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(SimulatorApi.class);

  @BeforeEach
  void prepare() {

    stored = new StoredLoanRequests(loanRequests, transactionManager);

  }

  private static LoanApprovalApi as(
      final String user) {

    return CockpitUsers.callingAs(user, PORT);

  }

  private String requestedBy(
      final String user,
      final String customerNumber) {

    return as(user)
        .requestLoan(new com.acme.bank.loanapproval.api.client.model.LoanRequest(
            user,
            customerNumber,
            new BigDecimal("25000.00"),
            60,
            "A new kitchen",
            List.of(new com.acme.bank.loanapproval.api.client.model.DocumentHandedIn(
                com.acme.bank.loanapproval.api.client.model.DocumentType.IDENTITY_DOCUMENT, "ARC-1001"))))
        .loanRequestNumber();

  }

  private String openTaskOf(
      final String number) {

    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> stored
            .tasksOf(number)
            .stream()
            .anyMatch(StoredLoanRequests.StoredTask::open));
    return stored
        .tasksOf(number)
        .stream()
        .filter(StoredLoanRequests.StoredTask::open)
        .findFirst()
        .orElseThrow()
        .taskId();

  }

  /** A loan request of Mark Medium with the task "Assess risk" open. */
  private record Assessment(
      String number,
      String taskId) {
  }

  private Assessment assessmentOf() {

    final var number = new LoanRequestsWithCompleteDocuments(stored, PORT).of(MARK_MEDIUM, new BigDecimal("4000.00"));
    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> openAssessRiskOf(number) != null);
    return new Assessment(number, openAssessRiskOf(number));

  }

  private String openAssessRiskOf(
      final String number) {

    try {
      return as("bob")
          .openAssessRisk(number)
          .taskId();
    } catch (HttpClientErrorException.NotFound notOpen) {
      return null;
    }

  }

  private Map<String, Object> awaitReport(
      final String taskId,
      final Predicate<Map<String, Object>> condition) {

    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> lastReportOf(taskId), report -> (report != null) && condition.test(report));
    return lastReportOf(taskId);

  }

  private Map<String, Object> lastReportOf(
      final String taskId) {

    try {
      return cockpitReports
          .getLastReportOfUserTask(taskId)
          .getBody();
    } catch (HttpClientErrorException.NotFound e) {
      return null;
    }

  }

  private String searchTextOfCase(
      final String number) {

    return CockpitCases
        .awaitCase(cockpit, number, workflow -> workflow.getDetailsFulltextSearch() != null)
        .getDetailsFulltextSearch();

  }

  /** Somebody who worked on the task and then left the group: the simulator cannot change a group while it runs. */
  private void markAsWorker(
      final String number,
      final String taskId,
      final String user) {

    new TransactionTemplate(transactionManager).executeWithoutResult(status -> loanRequests
        .findById(number)
        .orElseThrow()
        .getTask(taskId)
        .orElseThrow()
        .recordWork(user));

  }

  @Test
  @DisplayName("AC-49 the open task Call customer of a loan request carries name, customer number, phone number and case number to search")
  void theTaskCanBeFoundByThePhoneNumber() {

    final var number = requestedBy("alice", JANE_ROE);
    final var taskId = openTaskOf(number);

    final var report = awaitReport(taskId, found -> found.get("detailsFulltextSearch") != null);

    assertThat((String) report.get("detailsFulltextSearch"))
        .contains("Jane Roe")
        .contains(JANE_ROE)
        .contains(JANES_PHONE)
        .contains(number);

  }

  @Test
  @DisplayName("AC-49 the digits of the phone number alone find the task as well, a caller does not spell the blanks")
  void theDigitsOfThePhoneNumberFindTheTask() {

    final var number = requestedBy("alice", JANE_ROE);
    final var taskId = openTaskOf(number);

    final var report = awaitReport(taskId, found -> found.get("detailsFulltextSearch") != null);

    assertThat((String) report.get("detailsFulltextSearch")).contains("4315550 1001".replace(" ", ""));

  }

  @Test
  @DisplayName("AC-49 the case of a loan request carries name, customer number, phone number and case number to search")
  void theLoanRequestCanBeFoundByThePhoneNumber() {

    final var number = requestedBy("alice", JANE_ROE);

    assertThat(searchTextOfCase(number))
        .contains("Jane Roe")
        .contains(JANE_ROE)
        .contains(JANES_PHONE)
        .contains(number);

  }

  @Test
  @DisplayName("AC-49 the case of an overdraft request carries name, customer number, phone number and case number to search")
  void theOverdraftRequestCanBeFoundByThePhoneNumber() {

    final var number = as("alice")
        .requestOverdraft(new OverdraftRequestInput("alice", JANE_ROE, ACCOUNT_OF_JANE, new BigDecimal("1500.00")))
        .overdraftRequestNumber();

    assertThat(searchTextOfCase(number))
        .contains("Jane Roe")
        .contains(JANE_ROE)
        .contains(JANES_PHONE)
        .contains(number);

  }

  @Test
  @DisplayName("AC-49 a credit check holds no phone number, so its case cannot be found by it")
  void theCreditCheckHoldsNoPhoneNumber() {

    final var number = new LoanRequestsWithCompleteDocuments(stored, PORT).of(JANE_ROE);
    final var loanRequest = awaitAggregate(loanRequests, number, found -> found.getCreditCheckNumber() != null);
    final var creditCheck = awaitAggregate(creditChecks, loanRequest.getCreditCheckNumber());

    final var text = searchTextOfCase(creditCheck.getCreditCheckNumber());

    assertThat(text)
        .contains("Jane Roe")
        .contains(JANE_ROE)
        .contains(creditCheck.getCreditCheckNumber())
        .doesNotContain(JANES_PHONE)
        .doesNotContain("15550");

  }

  @Test
  @DisplayName("AC-48 a saved draft of Assess risk is on the task only: not on the case page, not in the history, not in the cockpit")
  void aDraftIsOnTheTaskOnly() {

    final var assessment = assessmentOf();
    final var number = assessment.number();

    as("bob").saveAssessRiskDraft(number, assessment.taskId(),
        new AssessRiskInput(Recommendation.REJECT, null, SECRET_DRAFT));

    assertThat(String.valueOf(as("alice").getLoanRequestCase(number))).doesNotContain(SECRET_DRAFT);
    assertThat(String.valueOf(as("alice").getLoanRequestChanges(number))).doesNotContain(SECRET_DRAFT);
    assertThat(as("alice")
        .getLoanRequestCase(number)
        .riskAssessment()).as("a draft is no result").isNull();
    final var report = awaitReport(assessment.taskId(), found -> found.get("details") != null);
    assertThat(String.valueOf(report)).doesNotContain(SECRET_DRAFT);
    assertThat(String.valueOf(CockpitCases.awaitCase(cockpit, number, workflow -> true)))
        .doesNotContain(SECRET_DRAFT);
    assertThat(as("carol")
        .getAssessRiskForm(number, assessment.taskId())
        .comment()).as("whoever opens the task next sees it").isEqualTo(SECRET_DRAFT);

  }

  @Test
  @DisplayName("AC-48 the task Approve loan shows the completed assessment and never the draft which came before")
  void theApproverNeverSeesTheDraft() {

    final var assessment = assessmentOf();
    final var number = assessment.number();
    as("bob").saveAssessRiskDraft(number, assessment.taskId(),
        new AssessRiskInput(Recommendation.REJECT, null, SECRET_DRAFT));
    as("bob").completeAssessRisk(number, assessment.taskId(),
        new AssessRiskInput(Recommendation.APPROVE, null, "Stable income"));
    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> openApproveLoanOf(number) != null);

    final var form = as("dave").getApproveLoanForm(number, openApproveLoanOf(number));

    assertThat(form.comment()).isEqualTo("Stable income");
    assertThat(form.recommendation()).isEqualTo(Recommendation.APPROVE);
    assertThat(form.decision()).as("the draft of the approver is another task's").isNull();
    assertThat(form.toString()).doesNotContain(SECRET_DRAFT);

  }

  private String openApproveLoanOf(
      final String number) {

    try {
      return as("dave")
          .openApproveLoan(number)
          .taskId();
    } catch (HttpClientErrorException.NotFound notOpen) {
      return null;
    }

  }

  @Test
  @DisplayName("AC-47 whoever completed Assess risk is admitted to the task in the cockpit, so the task stays in their list")
  void whoWorkedOnTheTaskIsAdmittedInTheCockpit() {

    final var assessment = assessmentOf();

    as("bob").completeAssessRisk(assessment.number(), assessment.taskId(),
        new AssessRiskInput(Recommendation.APPROVE, null, "Stable income"));

    final var report = awaitReport(assessment.taskId(), found -> found.get("admittedUsers") != null);
    assertThat(report.get("admittedUsers")).isEqualTo(List.of("bob"));

  }

  @Test
  @DisplayName("AC-47 whoever saved a draft is admitted too, before the task is done")
  void whoSavedADraftIsAdmitted() {

    final var assessment = assessmentOf();

    as("bob").saveAssessRiskDraft(assessment.number(), assessment.taskId(),
        new AssessRiskInput(Recommendation.REJECT, null, "A first thought"));

    final var report = awaitReport(assessment.taskId(), found -> found.get("admittedUsers") != null);
    assertThat(report.get("admittedUsers")).isEqualTo(List.of("bob"));

  }

  @Test
  @DisplayName("AC-47 somebody who worked on Assess risk and left RISK_TEAM opens the done task and reads it, but cannot change it")
  void aFormerWorkerReadsTheDoneTask() {

    final var assessment = assessmentOf();
    final var number = assessment.number();
    as("bob").completeAssessRisk(number, assessment.taskId(),
        new AssessRiskInput(Recommendation.APPROVE, null, "Stable income"));
    // John has no group at all: he stands for bob after bob left RISK_TEAM.
    markAsWorker(number, assessment.taskId(), "john");

    final var form = as("john").getAssessRiskForm(number, assessment.taskId());

    assertThat(form.readOnly()).isTrue();
    assertThat(form.comment()).isEqualTo("Stable income");
    assertThat(form.recommendation()).isEqualTo(Recommendation.APPROVE);
    assertThat(form.customerName()).isEqualTo("Mark Medium");
    assertThatThrownBy(() -> as("john").saveAssessRiskDraft(number, assessment.taskId(),
        new AssessRiskInput(Recommendation.REJECT, null, "Changed my mind")))
            .isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThatThrownBy(() -> as("john").completeAssessRisk(number, assessment.taskId(),
        new AssessRiskInput(Recommendation.REJECT, null, "Changed my mind")))
            .isInstanceOf(HttpClientErrorException.Forbidden.class);

  }

  @Test
  @DisplayName("AC-47 somebody who never worked on the task and is no member of RISK_TEAM is refused")
  void somebodyElseIsRefused() {

    final var assessment = assessmentOf();
    as("bob").completeAssessRisk(assessment.number(), assessment.taskId(),
        new AssessRiskInput(Recommendation.APPROVE, null, "Stable income"));

    assertThatThrownBy(() -> as("john").getAssessRiskForm(assessment.number(), assessment.taskId()))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThatThrownBy(() -> as("lea").getAssessRiskForm(assessment.number(), assessment.taskId()))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);

  }

  @Test
  @DisplayName("AC-47 a member of RISK_TEAM opens the done task as well, read only")
  void aMemberReadsTheDoneTaskReadOnly() {

    final var assessment = assessmentOf();
    as("bob").completeAssessRisk(assessment.number(), assessment.taskId(),
        new AssessRiskInput(Recommendation.APPROVE, null, "Stable income"));

    final var form = as("carol").getAssessRiskForm(assessment.number(), assessment.taskId());

    assertThat(form.readOnly()).isTrue();
    assertThat(form.comment()).isEqualTo("Stable income");
    assertThatThrownBy(() -> as("carol").saveAssessRiskDraft(assessment.number(), assessment.taskId(),
        new AssessRiskInput(Recommendation.REJECT, null, "Changed my mind")))
            .isInstanceOf(HttpClientErrorException.class);

  }

  @Test
  @DisplayName("AC-47 an open task is not read only for a member of RISK_TEAM")
  void anOpenTaskIsNotReadOnly() {

    final var assessment = assessmentOf();

    final var form = as("bob").getAssessRiskForm(assessment.number(), assessment.taskId());

    assertThat(form.readOnly()).isFalse();

  }

  @Test
  @DisplayName("AC-47 the approver who decided reads the done task Approve loan after leaving APPROVERS")
  void aFormerApproverReadsTheDoneTask() {

    final var assessment = assessmentOf();
    as("bob").completeAssessRisk(assessment.number(), assessment.taskId(),
        new AssessRiskInput(Recommendation.APPROVE, null, "Stable income"));
    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> openApproveLoanOf(assessment.number()) != null);
    final var taskId = openApproveLoanOf(assessment.number());
    as("dave").completeApproveLoan(assessment.number(), taskId, new ApproveLoanInput(ApprovalDecision.APPROVE, null));
    markAsWorker(assessment.number(), taskId, "john");

    final var form = as("john").getApproveLoanForm(assessment.number(), taskId);

    assertThat(form.readOnly()).isTrue();
    assertThat(form.decision()).isEqualTo(ApprovalDecision.APPROVE);

  }

  @Test
  @DisplayName("AC-47 the advisor who called the customer reads the done task Call customer after leaving ADVISORS")
  void aFormerAdvisorReadsTheDoneCall() {

    final var number = requestedBy("alice", JANE_ROE);
    final var taskId = openTaskOf(number);
    as("alice").completeCallCustomer(number, taskId,
        new com.acme.bank.loanapproval.api.client.model.CallCustomerInput(true));
    markAsWorker(number, taskId, "john");

    final var form = as("john").getCallCustomerForm(number, taskId);

    assertThat(form.readOnly()).isTrue();
    assertThat(form.customerName()).isEqualTo("Jane Roe");

  }

}
