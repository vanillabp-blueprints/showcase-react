package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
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
import com.acme.bank.loanapproval.api.client.model.Recommendation;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.usertask.ApproveLoanTaskData;
import com.acme.bank.simulator.testapi.client.CorrespondenceApi;
import com.acme.bank.simulator.testapi.client.model.LetterRecord;

import io.vanillabp.cockpit.devshell.simulator.api.client.SimulatorApi;
import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("An approver approves or rejects, with four eyes")
class ApprovalIT extends ScenarioTest {

  /** Mark Medium: the score 520. 4,000.00 EUR is MEDIUM. */
  private static final String MARK_MEDIUM = "C-100007";

  private static final BigDecimal AMOUNT = new BigDecimal("4000.00");

  private static final ApproveLoanInput APPROVE = new ApproveLoanInput(ApprovalDecision.APPROVE, null);

  private static final ApproveLoanInput REJECT = new ApproveLoanInput(ApprovalDecision.REJECT, "Too risky");

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  @Autowired
  private PlatformTransactionManager transactionManager;

  private StoredLoanRequests stored;

  private final CorrespondenceApi letters = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(CorrespondenceApi.class);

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

  /** A loan request with the task "Approve loan" open. */
  private record Approval(
      String number,
      String taskId) {
  }

  /** Carol assesses the risk of a MEDIUM loan, and the task "Approve loan" opens. */
  private Approval approvalOf() {

    final var number = new LoanRequestsWithCompleteDocuments(stored, PORT).of(MARK_MEDIUM, AMOUNT);
    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> openAssessRiskOf(number) != null);
    as("carol").completeAssessRisk(number, openAssessRiskOf(number),
        new AssessRiskInput(Recommendation.APPROVE, "A guarantor", "Stable income"));
    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> openApproveLoanOf(number) != null);
    return new Approval(number, openApproveLoanOf(number));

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

  private LetterRecord awaitLetter(
      final String reference) {

    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> letterOf(reference) != null);
    return letterOf(reference);

  }

  private LetterRecord letterOf(
      final String reference) {

    try {
      return letters.letter(reference);
    } catch (HttpClientErrorException.NotFound notSentYet) {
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

  @Test
  @DisplayName("5.7 when Approve loan opens, the status is Waiting for approval in both languages")
  void theStatusIsWaitingForApproval() {

    final var approval = approvalOf();

    assertThat(loanRequests
        .findById(approval.number())
        .orElseThrow()
        .getStatus()).isEqualTo(LoanRequestStatus.WAITING_FOR_APPROVAL);
    final var shown = CockpitCases.awaitCase(cockpit, approval.number(), workflow -> workflow
        .getDetails()
        .get("status")
        .toString()
        .contains("Waiting for approval"));
    assertThat(shown.getDetails()).containsEntry("status",
        Map.of("en", "Waiting for approval", "de", "Warten auf Genehmigung"));

  }

  @Test
  @DisplayName("AC-22 the task is for APPROVERS and names carol, who assessed the risk, and alice, who requested the loan, as excluded")
  void theAnalystAndTheRequesterAreExcluded() {

    final var approval = approvalOf();

    final var report = awaitReport(approval.taskId(), found -> found.get("details") != null);

    assertThat(report).containsEntry("candidateGroups", List.of("APPROVERS"));
    assertThat(report.get("assignee")).isNull();
    @SuppressWarnings("unchecked")
    final var excluded = (List<String>) report.get("excludedCandidateUsers");
    assertThat(excluded).containsExactlyInAnyOrder("carol", "alice");

  }

  @Test
  @DisplayName("AC-22 carol assessed the risk: her form is read only, her attempts to save and complete are refused, and dave can approve it")
  void theAnalystCannotApproveButAnotherApproverCan() {

    final var approval = approvalOf();
    final var number = approval.number();

    final var carols = as("carol").getApproveLoanForm(number, approval.taskId());
    assertThat(carols.readOnly()).isTrue();
    assertThat(carols.assessedBy()).isEqualTo("carol");
    assertThat(carols.customerName()).as("she may read it").isEqualTo("Mark Medium");
    assertThatThrownBy(() -> as("carol").saveApproveLoanDraft(number, approval.taskId(), REJECT))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThatThrownBy(() -> as("carol").completeApproveLoan(number, approval.taskId(), APPROVE))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThat(openApproveLoanOf(number)).as("nothing was completed").isEqualTo(approval.taskId());
    assertThat(stored
        .taskOf(number, approval.taskId())
        .orElseThrow()
        .open()).isTrue();

    assertThat(as("dave")
        .getApproveLoanForm(number, approval.taskId())
        .readOnly()).isFalse();
    as("dave").completeApproveLoan(number, approval.taskId(), APPROVE);

    final var done = stored
        .taskOf(number, approval.taskId())
        .orElseThrow();
    assertThat(done.open()).isFalse();
    assertThat(done.completedBy()).isEqualTo("dave");
    awaitAggregate(loanRequests, number, found -> found.getStatus() == LoanRequestStatus.WAITING_FOR_INTEREST_RATES);

  }

  @Test
  @DisplayName("AC-22 whoever requested the loan may not approve it either: the form is read only and completing is refused")
  void theRequesterCannotApprove() {

    final var approval = approvalOf();
    final var number = approval.number();
    new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
      final var loanRequest = loanRequests
          .findById(number)
          .orElseThrow();
      loanRequest.setRequestedBy("dave");
      loanRequests.save(loanRequest);
    });

    assertThat(as("dave")
        .getApproveLoanForm(number, approval.taskId())
        .readOnly()).isTrue();
    assertThatThrownBy(() -> as("dave").completeApproveLoan(number, approval.taskId(), APPROVE))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThat(openApproveLoanOf(number)).isEqualTo(approval.taskId());

  }

  @Test
  @DisplayName("AC-23 the due date is the promised answer date, every approver is notified whatever their settings say, and the title names amount, customer and date")
  void theTaskIsDueOnThePromisedAnswerDate() {

    final var approval = approvalOf();

    final var report = awaitReport(approval.taskId(), found -> found.get("details") != null);

    final var promised = loanRequests
        .findById(approval.number())
        .orElseThrow()
        .getPromisedAnswerDate();
    assertThat(OffsetDateTime
        .parse((String) report.get("dueDate"))
        .atZoneSameInstant(ZoneId.of("Europe/Vienna"))
        .toLocalDate()).isEqualTo(promised);
    assertThat(report).containsEntry("notificationDelivery", "FORCE");
    assertThat(report).containsEntry("title", Map.of(
        "en", "Approve 4,000.00 EUR for Mark Medium by "
            + promised.format(DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH)),
        "de", "4.000,00 EUR für Mark Medium bis " + promised.format(DateTimeFormatter.ofPattern("dd.MM.yyyy"))
            + " genehmigen"));
    @SuppressWarnings("unchecked")
    final var details = (Map<String, Object>) report.get("details");
    assertThat(details)
        .containsEntry("customer", "Mark Medium")
        .containsEntry("amount", Map.of("en", "4,000.00 EUR", "de", "4.000,00 EUR"))
        .containsEntry("riskClass", Map.of("en", "Medium", "de", "Mittel"))
        .containsEntry("promisedAnswerDate", promised.toString());

  }

  @Test
  @DisplayName("AC-24 when the approver rejects, the letter LOAN_REJECTED with the reason NOT_APPROVED is sent and the case ends as Rejected")
  void aRejectionSendsTheLetterAndEndsTheCase() {

    final var approval = approvalOf();

    as("dave").completeApproveLoan(approval.number(), approval.taskId(), REJECT);

    final var letter = awaitLetter(approval.number() + "-LOAN_REJECTED");
    assertThat(letter.template()).isEqualTo("LOAN_REJECTED");
    assertThat(letter.timesSent()).isEqualTo(1);
    assertThat(letter.data())
        .containsEntry("loanRequestNumber", approval.number())
        .containsEntry("reason", "NOT_APPROVED");
    awaitAggregate(loanRequests, approval.number(), found -> found.getStatus() == LoanRequestStatus.REJECTED);
    final var ended = CockpitCases.awaitCase(cockpit, approval.number(), workflow -> workflow.getEndedAt() != null);
    assertThat(ended.getDetails()).containsEntry("status", Map.of("en", "Rejected", "de", "Abgelehnt"));
    assertThat(stored
        .taskOf(approval.number(), approval.taskId())
        .orElseThrow()
        .data()).isEqualTo(new ApproveLoanTaskData(
            com.acme.bank.loanapproval.model.ApprovalDecision.REJECT, "Too risky"));

  }

  @Test
  @DisplayName("AC-24 an approval sends no letter of rejection and the loan request goes on")
  void anApprovalSendsNoRejection() {

    final var approval = approvalOf();

    as("dave").completeApproveLoan(approval.number(), approval.taskId(), APPROVE);

    awaitAggregate(loanRequests, approval.number(),
        found -> found.getStatus() == LoanRequestStatus.WAITING_FOR_INTEREST_RATES);
    assertThat(letterOf(approval.number() + "-LOAN_REJECTED")).isNull();

  }

  @Test
  @DisplayName("11.3 the form shows the case data and the risk assessment with who did it, and keeps a draft with the task only")
  void theFormShowsTheAssessmentAndKeepsADraft() {

    final var approval = approvalOf();
    final var number = approval.number();

    final var form = as("dave").getApproveLoanForm(number, approval.taskId());
    assertThat(form.customerName()).isEqualTo("Mark Medium");
    assertThat(form.amount()).isEqualByComparingTo("4000.00");
    assertThat(form.score()).isEqualTo(520);
    assertThat(form.riskClass().getValue()).isEqualTo("MEDIUM");
    assertThat(form.documents()).hasSize(2);
    assertThat(form.recommendation()).isEqualTo(Recommendation.APPROVE);
    assertThat(form.collateral()).isEqualTo("A guarantor");
    assertThat(form.comment()).isEqualTo("Stable income");
    assertThat(form.assessedBy()).isEqualTo("carol");
    assertThat(form.readOnly()).isFalse();
    assertThat(form.decision()).isNull();

    as("dave").saveApproveLoanDraft(number, approval.taskId(), REJECT);

    final var reopened = as("dave").getApproveLoanForm(number, approval.taskId());
    assertThat(reopened.decision()).isEqualTo(ApprovalDecision.REJECT);
    assertThat(reopened.reason()).isEqualTo("Too risky");
    assertThat(stored
        .taskOf(number, approval.taskId())
        .orElseThrow()
        .open()).as("a draft completes nothing").isTrue();
    assertThat(loanRequests
        .findById(number)
        .orElseThrow()
        .getStatus()).isEqualTo(LoanRequestStatus.WAITING_FOR_APPROVAL);
    assertThat(letterOf(number + "-LOAN_REJECTED")).as("a draft decides nothing").isNull();

  }

  @Test
  @DisplayName("11.3 the decision is required, a rejection needs a reason, and the reason holds at most 1,000 characters")
  void theEntriesAreChecked() {

    final var approval = approvalOf();
    final var number = approval.number();
    final var dave = as("dave");

    assertRefused(() -> dave.completeApproveLoan(number, approval.taskId(), new ApproveLoanInput(null, null)),
        "decision", "MISSING");
    assertRefused(() -> dave.completeApproveLoan(number, approval.taskId(),
        new ApproveLoanInput(ApprovalDecision.REJECT, "   ")), "reason", "MISSING");
    assertRefused(() -> dave.completeApproveLoan(number, approval.taskId(),
        new ApproveLoanInput(ApprovalDecision.APPROVE, "x".repeat(1001))), "reason", "TOO_LONG");
    assertThat(openApproveLoanOf(number)).as("nothing was completed").isEqualTo(approval.taskId());

    dave.completeApproveLoan(number, approval.taskId(),
        new ApproveLoanInput(ApprovalDecision.APPROVE, "y".repeat(1000)));

    assertThat(stored
        .taskOf(number, approval.taskId())
        .orElseThrow()
        .open()).isFalse();

  }

  private static void assertRefused(
      final org.assertj.core.api.ThrowableAssert.ThrowingCallable call,
      final String field,
      final String code) {

    assertThatThrownBy(call)
        .isInstanceOfSatisfying(HttpClientErrorException.BadRequest.class, refused -> assertThat(
            refused.getResponseBodyAsString())
                .contains("\"field\":\"" + field + "\"")
                .contains("\"code\":\"" + code + "\""));

  }

  @Test
  @DisplayName("11.2 only APPROVERS read, save or complete the form")
  void onlyApproversWorkOnTheForm() {

    final var approval = approvalOf();
    final var number = approval.number();

    for (final var user : new String[] { "alice", "lea", "frank", "bob", "grace", "john" }) {
      final var notApprover = as(user);
      assertThatThrownBy(() -> notApprover.openApproveLoan(number))
          .as("find as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
      assertThatThrownBy(() -> notApprover.getApproveLoanForm(number, approval.taskId()))
          .as("read as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
      assertThatThrownBy(() -> notApprover.saveApproveLoanDraft(number, approval.taskId(), APPROVE))
          .as("save as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
      assertThatThrownBy(() -> notApprover.completeApproveLoan(number, approval.taskId(), APPROVE))
          .as("complete as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
    }
    assertThatThrownBy(() -> as(null).getApproveLoanForm(number, approval.taskId()))
        .as("read by nobody who is logged in")
        .isInstanceOf(HttpClientErrorException.Forbidden.class);

    assertThat(openApproveLoanOf(number)).isEqualTo(approval.taskId());

  }

  @Test
  @DisplayName("11.3 a task which is unknown or of another loan request is not found, and a done task is read only")
  void aTaskWhichIsNotOpenIsNotFound() {

    final var approval = approvalOf();
    final var number = approval.number();
    final var dave = as("dave");

    assertThatThrownBy(() -> dave.getApproveLoanForm(number, "unknown"))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    assertThatThrownBy(() -> dave.getApproveLoanForm("LR-2000-000000", approval.taskId()))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    dave.completeApproveLoan(number, approval.taskId(), APPROVE);
    assertThat(dave
        .getApproveLoanForm(number, approval.taskId())
        .readOnly()).as("a done task can be read, not changed").isTrue();
    assertThatThrownBy(() -> dave.completeApproveLoan(number, approval.taskId(), APPROVE))
        .isInstanceOf(HttpClientErrorException.NotFound.class);

  }

}
