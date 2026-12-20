package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.loanapproval.api.client.LoanApprovalApi;
import com.acme.bank.loanapproval.api.client.model.AssessRiskInput;
import com.acme.bank.loanapproval.api.client.model.Recommendation;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.RiskClass;
import com.acme.bank.loanapproval.model.usertask.AssessRiskTaskData;
import com.acme.bank.simulator.testapi.client.CorrespondenceApi;
import com.acme.bank.simulator.testapi.client.model.LetterRecord;

import io.vanillabp.cockpit.devshell.simulator.api.client.SimulatorApi;
import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("The risk team assesses medium and high risk loans")
class AssessRiskIT extends ScenarioTest {

  /** Mark Medium: the score 520. 4,000.00 EUR is MEDIUM, 20,000.00 EUR is HIGH. */
  private static final String MARK_MEDIUM = "C-100007";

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

  /** A loan request with the task "Assess risk" open. */
  private record Assessment(
      String number,
      String taskId) {
  }

  private Assessment assessmentOf(
      final BigDecimal amount) {

    final var number = new LoanRequestsWithCompleteDocuments(stored, PORT).of(MARK_MEDIUM, amount);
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

  private static final BigDecimal MEDIUM_AMOUNT = new BigDecimal("4000.00");

  private static final BigDecimal HIGH_AMOUNT = new BigDecimal("20000.00");

  private static final AssessRiskInput APPROVE = new AssessRiskInput(Recommendation.APPROVE, null, "Stable income");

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
  @DisplayName("5.2 a MEDIUM loan opens the task Assess risk, and the status is Risk assessment in both languages")
  void aMediumLoanOpensTheTask() {

    final var assessment = assessmentOf(MEDIUM_AMOUNT);

    final var loanRequest = loanRequests
        .findById(assessment.number())
        .orElseThrow();
    assertThat(loanRequest.getRiskClass()).isEqualTo(RiskClass.MEDIUM);
    assertThat(loanRequest.getStatus()).isEqualTo(LoanRequestStatus.RISK_ASSESSMENT);
    final var shown = CockpitCases.awaitCase(cockpit, assessment.number(), workflow -> workflow
        .getDetails()
        .get("status")
        .toString()
        .contains("Risk assessment"));
    assertThat(shown.getDetails()).containsEntry("status", Map.of("en", "Risk assessment", "de", "Risikobewertung"));
    assertThat(shown.getEndedAt()).as("the case waits for the risk team").isNull();

  }

  @Test
  @DisplayName("5.2 a HIGH loan opens the task Assess risk as well")
  void aHighLoanOpensTheTask() {

    final var assessment = assessmentOf(HIGH_AMOUNT);

    assertThat(loanRequests
        .findById(assessment.number())
        .orElseThrow()
        .getRiskClass()).isEqualTo(RiskClass.HIGH);

  }

  @Test
  @DisplayName("5.2 a very large loan opens the task Assess risk: the decision Very large loan? takes the flow yes or no, then the task")
  void aVeryLargeLoanOpensTheTask() {

    final var assessment = assessmentOf(new BigDecimal("150000.00"));

    final var loanRequest = loanRequests
        .findById(assessment.number())
        .orElseThrow();
    assertThat(loanRequest.isVeryLargeLoan()).isTrue();
    assertThat(loanRequest.getRiskClass()).isEqualTo(RiskClass.HIGH);

  }

  @Test
  @DisplayName("11.2 a Assess risk task is for RISK_TEAM, assigned to nobody, due two days later, titled for the customer")
  void theTaskIsForTheRiskTeam() {

    final var assessment = assessmentOf(MEDIUM_AMOUNT);

    final var report = awaitReport(assessment.taskId(), found -> found.get("details") != null);

    assertThat(report)
        .containsEntry("candidateGroups", List.of("RISK_TEAM"))
        .containsEntry("title", Map.of(
            "en", "Assess the risk of 4,000.00 EUR for Mark Medium",
            "de", "Risiko von 4.000,00 EUR für Mark Medium bewerten"));
    assertThat(report.get("assignee")).isNull();
    assertThat(OffsetDateTime.parse((String) report.get("dueDate")))
        .isCloseTo(OffsetDateTime.now().plusDays(2), within(1, ChronoUnit.MINUTES));
    @SuppressWarnings("unchecked")
    final var details = (Map<String, Object>) report.get("details");
    assertThat(details)
        .containsEntry("customer", "Mark Medium")
        .containsEntry("amount", Map.of("en", "4,000.00 EUR", "de", "4.000,00 EUR"))
        .containsEntry("riskClass", Map.of("en", "Medium", "de", "Mittel"));

  }

  @Test
  @DisplayName("AC-20 the cockpit sends no notification for Assess risk: the delivery is suppressed")
  void theCockpitSendsNoNotification() {

    final var assessment = assessmentOf(MEDIUM_AMOUNT);

    final var report = awaitReport(assessment.taskId(), found -> found.get("details") != null);

    assertThat(report).containsEntry("notificationDelivery", "SUPPRESS");

  }

  @Test
  @DisplayName("AC-20 when the task opens, the mail RISK_TEAM_NEW_ASSESSMENT goes to the mailbox RISK_TEAM, once")
  void theRiskTeamGetsOneMail() {

    final var assessment = assessmentOf(MEDIUM_AMOUNT);

    final var mail = awaitLetter(assessment.number() + "-RISK_TEAM_NEW_ASSESSMENT");

    assertThat(mail.template()).isEqualTo("RISK_TEAM_NEW_ASSESSMENT");
    assertThat(mail.recipientKind()).isEqualTo("INTERNAL_MAILBOX");
    assertThat(mail.recipientId()).isEqualTo("RISK_TEAM");
    assertThat(mail.timesSent()).isEqualTo(1);
    assertThat(mail.data())
        .containsEntry("loanRequestNumber", assessment.number())
        .containsEntry("customer", "Mark Medium")
        .containsEntry("amount", "4000.00 EUR");

  }

  @Test
  @DisplayName("11.3 the form shows customer, amount, term, purpose, score, risk class and the documents with their check results, and keeps a draft with the task only")
  void theFormShowsTheCaseAndKeepsADraft() {

    final var assessment = assessmentOf(HIGH_AMOUNT);
    final var number = assessment.number();

    final var form = as("bob").getAssessRiskForm(number, assessment.taskId());
    assertThat(form.customerName()).isEqualTo("Mark Medium");
    assertThat(form.amount()).isEqualByComparingTo("20000.00");
    assertThat(form.termMonths()).isEqualTo(24);
    assertThat(form.purpose()).isEqualTo("A new bike");
    assertThat(form.score()).isEqualTo(520);
    assertThat(form.riskClass().getValue()).isEqualTo("HIGH");
    assertThat(form.documents()).hasSize(3);
    assertThat(form
        .documents()
        .getFirst()
        .decision()
        .getValue()).isEqualTo("ACCEPT");
    assertThat(form.recommendation()).isNull();
    assertThat(form.comment()).isNull();

    as("bob").saveAssessRiskDraft(number, assessment.taskId(),
        new AssessRiskInput(Recommendation.REJECT, "House", "Thin income"));

    final var reopened = as("carol").getAssessRiskForm(number, assessment.taskId());
    assertThat(reopened.recommendation()).isEqualTo(Recommendation.REJECT);
    assertThat(reopened.collateral()).isEqualTo("House");
    assertThat(reopened.comment()).isEqualTo("Thin income");
    assertThat(stored
        .taskOf(number, assessment.taskId())
        .orElseThrow()
        .data()).isEqualTo(new AssessRiskTaskData(
            com.acme.bank.loanapproval.model.Recommendation.REJECT, "House", "Thin income"));
    assertThat(stored
        .taskOf(number, assessment.taskId())
        .orElseThrow()
        .open()).as("a draft completes nothing").isTrue();
    assertThat(loanRequests
        .findById(number)
        .orElseThrow()
        .getStatus()).as("a draft changes nothing about the case").isEqualTo(LoanRequestStatus.RISK_ASSESSMENT);

  }

  @Test
  @DisplayName("AC-19 a HIGH loan without collateral is refused, and the task stays open")
  void aHighLoanNeedsCollateral() {

    final var assessment = assessmentOf(HIGH_AMOUNT);
    final var bob = as("bob");

    assertRefused(() -> bob.completeAssessRisk(assessment.number(), assessment.taskId(), APPROVE), "collateral");
    assertRefused(() -> bob.completeAssessRisk(assessment.number(), assessment.taskId(),
        new AssessRiskInput(Recommendation.APPROVE, "   ", "Stable income")), "collateral");

    assertThat(openAssessRiskOf(assessment.number())).as("nothing was completed").isEqualTo(assessment.taskId());
    assertThat(stored
        .taskOf(assessment.number(), assessment.taskId())
        .orElseThrow()
        .open()).isTrue();

  }

  @Test
  @DisplayName("AC-19 a HIGH loan with collateral is assessed, and a MEDIUM loan needs none")
  void collateralIsNeededOnlyForHigh() {

    final var high = assessmentOf(HIGH_AMOUNT);
    as("bob").completeAssessRisk(high.number(), high.taskId(),
        new AssessRiskInput(Recommendation.APPROVE, "A mortgage on the flat", "Stable income"));
    final var medium = assessmentOf(MEDIUM_AMOUNT);
    as("bob").completeAssessRisk(medium.number(), medium.taskId(), APPROVE);

    assertThat(stored
        .taskOf(high.number(), high.taskId())
        .orElseThrow()
        .open()).isFalse();
    assertThat(stored
        .taskOf(medium.number(), medium.taskId())
        .orElseThrow()
        .open()).isFalse();

  }

  @Test
  @DisplayName("11.3 recommendation and comment are required, collateral holds at most 500 and the comment at most 1,000 characters")
  void theEntriesAreChecked() {

    final var assessment = assessmentOf(MEDIUM_AMOUNT);
    final var number = assessment.number();
    final var bob = as("bob");

    assertRefused(() -> bob.completeAssessRisk(number, assessment.taskId(), new AssessRiskInput(null, null, null)),
        "recommendation", "comment");
    assertRefused(() -> bob.completeAssessRisk(number, assessment.taskId(),
        new AssessRiskInput(Recommendation.APPROVE, null, "   ")), "comment");
    assertTooLong(() -> bob.completeAssessRisk(number, assessment.taskId(),
        new AssessRiskInput(Recommendation.APPROVE, "x".repeat(501), "fine")), "collateral");
    assertTooLong(() -> bob.completeAssessRisk(number, assessment.taskId(),
        new AssessRiskInput(Recommendation.APPROVE, null, "x".repeat(1001))), "comment");
    bob.completeAssessRisk(number, assessment.taskId(),
        new AssessRiskInput(Recommendation.APPROVE, "x".repeat(500), "y".repeat(1000)));

    assertThat(stored
        .taskOf(number, assessment.taskId())
        .orElseThrow()
        .open()).isFalse();

  }

  private static void assertRefused(
      final org.assertj.core.api.ThrowableAssert.ThrowingCallable call,
      final String... fields) {

    assertThatThrownBy(call)
        .isInstanceOfSatisfying(HttpClientErrorException.BadRequest.class, refused -> {
          for (final var field : fields) {
            assertThat(refused.getResponseBodyAsString())
                .contains("\"field\":\"" + field + "\"")
                .contains("\"code\":\"MISSING\"");
          }
        });

  }

  private static void assertTooLong(
      final org.assertj.core.api.ThrowableAssert.ThrowingCallable call,
      final String field) {

    assertThatThrownBy(call)
        .isInstanceOfSatisfying(HttpClientErrorException.BadRequest.class, refused -> assertThat(
            refused.getResponseBodyAsString())
                .contains("\"field\":\"" + field + "\"")
                .contains("\"code\":\"TOO_LONG\""));

  }

  @Test
  @DisplayName("5.2 the completed assessment keeps who did it, and the loan request goes on to the next step")
  void theAssessmentIsKeptAndTheLoanGoesOn() {

    final var assessment = assessmentOf(MEDIUM_AMOUNT);

    as("carol").completeAssessRisk(assessment.number(), assessment.taskId(),
        new AssessRiskInput(Recommendation.APPROVE, "A guarantor", "Stable income"));

    final var done = stored
        .taskOf(assessment.number(), assessment.taskId())
        .orElseThrow();
    assertThat(done.completedBy()).isEqualTo("carol");
    assertThat(done.data()).isEqualTo(new AssessRiskTaskData(
        com.acme.bank.loanapproval.model.Recommendation.APPROVE, "A guarantor", "Stable income"));
    awaitAggregate(loanRequests, assessment.number(),
        found -> found.getStatus() == LoanRequestStatus.WAITING_FOR_APPROVAL);
    assertThat(letterOf(assessment.number() + "-RISK_TEAM_NEW_ASSESSMENT").timesSent()).isEqualTo(1);

  }

  @Test
  @DisplayName("11.2 only the risk team reads, saves or completes the form")
  void onlyTheRiskTeamWorksOnTheForm() {

    final var assessment = assessmentOf(MEDIUM_AMOUNT);
    final var number = assessment.number();

    for (final var user : new String[] { "alice", "lea", "john", "frank", "dave" }) {
      final var notRiskTeam = as(user);
      assertThatThrownBy(() -> notRiskTeam.openAssessRisk(number))
          .as("find as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
      assertThatThrownBy(() -> notRiskTeam.getAssessRiskForm(number, assessment.taskId()))
          .as("read as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
      assertThatThrownBy(() -> notRiskTeam.saveAssessRiskDraft(number, assessment.taskId(), APPROVE))
          .as("save as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
      assertThatThrownBy(() -> notRiskTeam.completeAssessRisk(number, assessment.taskId(), APPROVE))
          .as("complete as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
    }
    assertThatThrownBy(() -> as(null).getAssessRiskForm(number, assessment.taskId()))
        .as("read by nobody who is logged in")
        .isInstanceOf(HttpClientErrorException.Forbidden.class);

    assertThat(openAssessRiskOf(number)).isEqualTo(assessment.taskId());

  }

  @Test
  @DisplayName("11.3 a task which is unknown or of another loan request is not found, and a done task is read only")
  void aTaskWhichIsNotOpenIsNotFound() {

    final var assessment = assessmentOf(MEDIUM_AMOUNT);
    final var number = assessment.number();
    final var bob = as("bob");

    assertThatThrownBy(() -> bob.getAssessRiskForm(number, "unknown"))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    assertThatThrownBy(() -> bob.getAssessRiskForm("LR-2000-000000", assessment.taskId()))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    bob.completeAssessRisk(number, assessment.taskId(), APPROVE);
    assertThat(bob
        .getAssessRiskForm(number, assessment.taskId())
        .readOnly()).as("a done task can be read, not changed").isTrue();
    assertThatThrownBy(() -> bob.completeAssessRisk(number, assessment.taskId(), APPROVE))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    assertThat(openAssessRiskOf(number)).isNull();

  }

}
