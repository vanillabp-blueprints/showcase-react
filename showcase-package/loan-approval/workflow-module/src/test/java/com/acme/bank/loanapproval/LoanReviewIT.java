package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.loanapproval.creditcheck.Asker;
import com.acme.bank.loanapproval.creditcheck.CreditCheckRepository;
import com.acme.bank.loanmaintenance.api.client.LoanMaintenanceApi;
import com.acme.bank.loanmaintenance.api.client.model.AssessLoanAtRiskInput;
import com.acme.bank.loanmaintenance.api.client.model.LoanDecision;
import com.acme.bank.loanmaintenance.api.client.model.StartPortfolioReviewInput;
import com.acme.bank.loanmaintenance.model.AggregateRepository;
import com.acme.bank.loanmaintenance.model.ReviewStatus;
import com.acme.bank.loanmaintenance.model.ReviewedLoan;
import com.acme.bank.loanmaintenance.model.ReviewedLoans;
import com.acme.bank.loanmaintenance.register.LoanRegisterEntries;
import com.acme.bank.loanmaintenance.register.LoanRegisterEntry;
import com.acme.bank.simulator.testapi.client.CorrespondenceApi;
import com.acme.bank.simulator.testapi.client.CreditAgencyApi;
import com.acme.bank.simulator.testapi.client.model.LetterRecord;

import io.vanillabp.cockpit.devshell.simulator.api.client.SimulatorApi;

/**
 * Every loan of a portfolio review is reviewed with a fresh credit check, and a loan at risk is
 * assessed by the risk team. Both workflow modules run in this application, as in production: the
 * review asks the credit check of loan-approval over the interface of interaction-api, and the
 * simulated agency gives the score, 480 for Jane Roe when the purpose is the portfolio monitoring.
 */
@DisplayName("Every selected loan is reviewed with a fresh credit check and loans at risk are assessed")
class LoanReviewIT extends ScenarioTest {

  private static final String JANE_ROE = "C-100001";

  private static final String JOHN_SIGNING = "C-100002";

  @Autowired
  private AggregateRepository reviews;

  @Autowired
  private ReviewedLoans reviewedLoans;

  @Autowired
  private LoanRegisterEntries register;

  @Autowired
  private CreditCheckRepository creditChecks;

  @Autowired
  private Clock clock;

  private final CorrespondenceApi letters = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(CorrespondenceApi.class);

  private final CreditAgencyApi agency = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(CreditAgencyApi.class);

  private final SimulatorApi cockpitReports = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(SimulatorApi.class);

  /** A review which runs holds its loans and stops the next requested one: every test starts clean. */
  @BeforeEach
  void noReviewRunsAndTheRegisterIsEmpty() {

    reviews
        .findAll()
        .stream()
        .filter(review -> review.getStatus() == ReviewStatus.RUNNING)
        .forEach(review -> {
          review.setStatus(ReviewStatus.FINISHED);
          reviews.save(review);
        });
    reviewedLoans.deleteAll();
    register.deleteAll();

  }

  private static LoanMaintenanceApi as(
      final String user) {

    return CockpitUsers.callingMaintenanceAs(user, PORT);

  }

  private LoanRegisterEntry loan(
      final String loanAccountNumber,
      final String customerNumber,
      final String customerName,
      final int lastKnownScore,
      final boolean onWatchList) {

    return register.save(LoanRegisterEntry
        .builder()
        .loanAccountNumber(loanAccountNumber)
        .loanRequestNumber("LR-2026-000123")
        .customerNumber(customerNumber)
        .customerName(customerName)
        .amount(new BigDecimal("25000.00"))
        .termMonths(60)
        .payoutDate(LocalDate.now(clock).minusMonths(20))
        .scoreAtPayout(lastKnownScore)
        .lastKnownScore(lastKnownScore)
        .onWatchList(onWatchList)
        .build());

  }

  private LoanRegisterEntry janeRoe(
      final boolean onWatchList) {

    return loan("LA-100001", JANE_ROE, "Jane Roe", 820, onWatchList);

  }

  private LoanRegisterEntry johnSigning() {

    return loan("LA-100002", JOHN_SIGNING, "John Signing", 700, false);

  }

  /** Grace presses "Start portfolio review". */
  private String startReview() {

    return as("grace")
        .startPortfolioReview(new StartPortfolioReviewInput("Quarterly check"))
        .reviewNumber();

  }

  private String openTaskOf(
      final String reviewNumber,
      final String loanAccountNumber) {

    try {
      return as("bob")
          .openAssessLoanAtRisk(reviewNumber, loanAccountNumber)
          .taskId();
    } catch (HttpClientErrorException.NotFound notOpen) {
      return null;
    }

  }

  private String awaitTaskOf(
      final String reviewNumber,
      final String loanAccountNumber) {

    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> openTaskOf(reviewNumber, loanAccountNumber) != null);
    return openTaskOf(reviewNumber, loanAccountNumber);

  }

  private ReviewedLoan awaitRow(
      final String reviewNumber,
      final String loanAccountNumber,
      final Predicate<ReviewedLoan> condition) {

    return awaitAggregate(reviewedLoans, ReviewedLoan.idOf(reviewNumber, loanAccountNumber), condition);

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
      final String taskId) {

    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> lastReportOf(taskId), report -> (report != null) && (report.get("details") != null));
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
  @DisplayName("AC-44 a loan of C-100001 with last score 820 and a new score 480 opens Assess loan at risk with the title 'Score of Jane Roe fell from 820 to 480'")
  void aLoanWhichFellOpensTheTask() {

    janeRoe(false);
    final var reviewNumber = startReview();

    final var taskId = awaitTaskOf(reviewNumber, "LA-100001");

    final var report = awaitReport(taskId);
    assertThat(report).containsEntry("title", Map.of(
        "en", "Score of Jane Roe fell from 820 to 480",
        "de", "Score von Jane Roe von 820 auf 480 gefallen"));
    final var row = reviewedLoans
        .findById(ReviewedLoan.idOf(reviewNumber, "LA-100001"))
        .orElseThrow();
    assertThat(row.getOldScore()).isEqualTo(820);
    assertThat(row.getNewScore()).isEqualTo(480);
    assertThat(row.isAtRisk()).isTrue();

  }

  @Test
  @DisplayName("11.2 Assess loan at risk is for RISK_TEAM, assigned to nobody, due 5 days later, with customer, loan account, old and new score as columns")
  void theTaskIsForTheRiskTeam() {

    janeRoe(false);
    final var reviewNumber = startReview();

    final var report = awaitReport(awaitTaskOf(reviewNumber, "LA-100001"));

    assertThat(report)
        .containsEntry("candidateGroups", List.of("RISK_TEAM"))
        .containsEntry("notificationDelivery", "USER_CONFIG");
    assertThat(report.get("assignee")).isNull();
    assertThat(OffsetDateTime.parse((String) report.get("dueDate")))
        .isCloseTo(OffsetDateTime.now().plusDays(5), within(1, ChronoUnit.MINUTES));
    @SuppressWarnings("unchecked")
    final var details = (Map<String, Object>) report.get("details");
    assertThat(details)
        .containsEntry("customer", "Jane Roe")
        .containsEntry("loanAccountNumber", "LA-100001")
        .containsEntry("oldScore", 820)
        .containsEntry("newScore", 480);

  }

  @Test
  @DisplayName("AC-44 the credit check of the review is a case of its own: asked by PORTFOLIO_REVIEW, with the review number, and the agency is told PORTFOLIO_MONITORING")
  void theCreditCheckIsAskedForThePortfolioReview() {

    janeRoe(false);
    final var reviewNumber = startReview();
    awaitTaskOf(reviewNumber, "LA-100001");

    final var asked = creditChecks
        .findAll()
        .stream()
        .filter(creditCheck -> reviewNumber.equals(creditCheck.getAskingCaseNumber()))
        .toList();

    assertThat(asked).hasSize(1);
    final var creditCheck = asked.getFirst();
    assertThat(creditCheck.getAskedBy()).isEqualTo(Asker.PORTFOLIO_REVIEW);
    assertThat(creditCheck.getAskingCaseItem()).isEqualTo("LA-100001");
    assertThat(creditCheck.getCustomerNumber()).isEqualTo(JANE_ROE);
    assertThat(creditCheck.customerName()).isEqualTo("Jane Roe");
    assertThat(agency
        .inquiry(creditCheck.getCreditCheckNumber())
        .purpose()).isEqualTo("PORTFOLIO_MONITORING");

  }

  @Test
  @DisplayName("9.3 a loan which did not fall needs no task: its result is recorded in the register at once")
  void aLoanWhichDidNotFallIsRecordedWithoutATask() {

    johnSigning();
    final var reviewNumber = startReview();

    final var row = awaitRow(reviewNumber, "LA-100002", found -> found.getReviewedAt() != null);

    assertThat(row.getNewScore()).isEqualTo(680);
    assertThat(row.isAtRisk()).isFalse();
    assertThat(row.getTaskId()).isNull();
    final var entry = register
        .findById("LA-100002")
        .orElseThrow();
    assertThat(entry.getLastKnownScore()).isEqualTo(680);
    assertThat(entry.getLastReviewDate()).isEqualTo(LocalDate.now(clock));
    assertThat(entry.isOnWatchList()).isFalse();
    assertThat(entry.getScoreAtPayout()).as("the score at payout stays as it was").isEqualTo(700);

  }

  @Test
  @DisplayName("9.3 a drop of 100 points is a loan at risk, even when the new score is not below 500")
  void aDropOf100PointsIsAtRisk() {

    loan("LA-100002", JOHN_SIGNING, "John Signing", 780, false);
    final var reviewNumber = startReview();

    final var taskId = awaitTaskOf(reviewNumber, "LA-100002");

    assertThat(awaitReport(taskId)).containsEntry("title", Map.of(
        "en", "Score of John Signing fell from 780 to 680",
        "de", "Score von John Signing von 780 auf 680 gefallen"));

  }

  @Test
  @DisplayName("11.3 the form shows the case data, keeps a draft with the task only and refuses everybody who is not in the risk team")
  void theFormShowsTheLoanAndKeepsADraft() {

    janeRoe(true);
    final var reviewNumber = startReview();
    final var taskId = awaitTaskOf(reviewNumber, "LA-100001");

    final var form = as("bob").getAssessLoanAtRiskForm(reviewNumber, taskId);
    assertThat(form.reviewNumber()).isEqualTo(reviewNumber);
    assertThat(form.loanAccountNumber()).isEqualTo("LA-100001");
    assertThat(form.customerName()).isEqualTo("Jane Roe");
    assertThat(form.amount()).isEqualByComparingTo("25000.00");
    assertThat(form.oldScore()).isEqualTo(820);
    assertThat(form.newScore()).isEqualTo(480);
    assertThat(form.onWatchList()).isTrue();
    assertThat(form.history()).isEmpty();
    assertThat(form.decision()).isNull();

    as("bob").saveAssessLoanAtRiskDraft(reviewNumber, taskId,
        new AssessLoanAtRiskInput(LoanDecision.TAKE_OFF_WATCH_LIST, "Paid the arrears"));

    final var reopened = as("carol").getAssessLoanAtRiskForm(reviewNumber, taskId);
    assertThat(reopened.decision()).isEqualTo(LoanDecision.TAKE_OFF_WATCH_LIST);
    assertThat(reopened.comment()).isEqualTo("Paid the arrears");
    assertThat(openTaskOf(reviewNumber, "LA-100001")).as("a draft completes nothing").isEqualTo(taskId);
    assertThat(register
        .findById("LA-100001")
        .orElseThrow()
        .isOnWatchList()).as("a draft changes nothing about the loan").isTrue();
    assertThatThrownBy(() -> as("alice").getAssessLoanAtRiskForm(reviewNumber, taskId))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThatThrownBy(() -> as("alice").completeAssessLoanAtRisk(reviewNumber, taskId,
        new AssessLoanAtRiskInput(LoanDecision.NO_ACTION, null)))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);

  }

  @Test
  @DisplayName("11.3 the decision is required, a comment is required unless No action, and Take off watch list only for a loan on it")
  void theEntriesAreChecked() {

    janeRoe(false);
    final var reviewNumber = startReview();
    final var taskId = awaitTaskOf(reviewNumber, "LA-100001");
    final var bob = as("bob");

    assertRefused(() -> bob.completeAssessLoanAtRisk(reviewNumber, taskId, new AssessLoanAtRiskInput(null, "Comment")),
        "decision", "MISSING");
    assertRefused(() -> bob.completeAssessLoanAtRisk(reviewNumber, taskId,
        new AssessLoanAtRiskInput(LoanDecision.PUT_ON_WATCH_LIST, "  ")), "comment", "MISSING");
    assertRefused(() -> bob.completeAssessLoanAtRisk(reviewNumber, taskId,
        new AssessLoanAtRiskInput(LoanDecision.PUT_ON_WATCH_LIST, "x".repeat(1001))), "comment", "TOO_LONG");
    assertRefused(() -> bob.completeAssessLoanAtRisk(reviewNumber, taskId,
        new AssessLoanAtRiskInput(LoanDecision.TAKE_OFF_WATCH_LIST, "Not on it")), "decision", "NOT_ON_WATCH_LIST");

    assertThat(openTaskOf(reviewNumber, "LA-100001")).as("nothing was completed").isEqualTo(taskId);

    bob.completeAssessLoanAtRisk(reviewNumber, taskId, new AssessLoanAtRiskInput(LoanDecision.NO_ACTION, null));

    awaitRow(reviewNumber, "LA-100001", found -> found.getReviewedAt() != null);

  }

  private static void assertRefused(
      final Runnable call,
      final String field,
      final String code) {

    assertThatThrownBy(call::run)
        .isInstanceOfSatisfying(HttpClientErrorException.BadRequest.class, refused -> assertThat(refused.getResponseBodyAsString())
            .contains("\"field\":\"" + field + "\"")
            .contains("\"code\":\"" + code + "\""));

  }

  @Test
  @DisplayName("9.3 Record review result: review date, new score and the watch list flag go into the register")
  void theDecisionIsRecordedInTheRegister() {

    janeRoe(false);
    final var reviewNumber = startReview();
    final var taskId = awaitTaskOf(reviewNumber, "LA-100001");

    as("bob").completeAssessLoanAtRisk(reviewNumber, taskId,
        new AssessLoanAtRiskInput(LoanDecision.PUT_ON_WATCH_LIST, "Score fell below 500"));

    final var row = awaitRow(reviewNumber, "LA-100001", found -> found.getReviewedAt() != null);
    assertThat(row.getDecision()).isEqualTo(com.acme.bank.loanmaintenance.model.LoanDecision.PUT_ON_WATCH_LIST);
    assertThat(row.getComment()).isEqualTo("Score fell below 500");
    assertThat(row.getDecidedBy()).isEqualTo("bob");
    final var entry = register
        .findById("LA-100001")
        .orElseThrow();
    assertThat(entry.isOnWatchList()).isTrue();
    assertThat(entry.getLastKnownScore()).isEqualTo(480);
    assertThat(entry.getLastReviewDate()).isEqualTo(LocalDate.now(clock));
    assertThat(entry.getScoreAtPayout()).isEqualTo(820);

  }

  @Test
  @DisplayName("AC-45 when every loan is done, the mail PORTFOLIO_REVIEW_REPORT with the counts goes to the mailbox RISK_MANAGERS, and the review ends with status Finished")
  void theReviewEndsWithTheReport() {

    janeRoe(false);
    johnSigning();
    loan("LA-100003", "C-100003", "Jack Nosign", 720, true);
    final var reviewNumber = startReview();
    final var taskId = awaitTaskOf(reviewNumber, "LA-100001");
    awaitRow(reviewNumber, "LA-100002", found -> found.getReviewedAt() != null);
    awaitRow(reviewNumber, "LA-100003", found -> found.getReviewedAt() != null);

    assertThat(reviews
        .findById(reviewNumber)
        .orElseThrow()
        .getStatus()).as("Jane Roe is not assessed yet").isEqualTo(ReviewStatus.RUNNING);
    assertThat(letterOf(reviewNumber + "-PORTFOLIO_REVIEW_REPORT")).isNull();

    as("bob").completeAssessLoanAtRisk(reviewNumber, taskId,
        new AssessLoanAtRiskInput(LoanDecision.PUT_ON_WATCH_LIST, "Score fell below 500"));

    final var finished = awaitAggregate(reviews, reviewNumber, review -> review.getStatus() == ReviewStatus.FINISHED);
    assertThat(finished.getFinishedAt()).isNotNull();
    final var mail = awaitLetter(reviewNumber + "-PORTFOLIO_REVIEW_REPORT");
    assertThat(mail.template()).isEqualTo("PORTFOLIO_REVIEW_REPORT");
    assertThat(mail.recipientKind()).isEqualTo("INTERNAL_MAILBOX");
    assertThat(mail.recipientId()).isEqualTo("RISK_MANAGERS");
    assertThat(mail.timesSent()).isEqualTo(1);
    assertThat(mail.data())
        .containsEntry("reviewNumber", reviewNumber)
        .containsEntry("reviewedLoans", 3)
        .containsEntry("loansAtRisk", 1)
        .containsEntry("putOnWatchList", 1)
        .containsEntry("takenOffWatchList", 0);
    assertThat(mail.data().get("atRisk").toString())
        .contains("LA-100001")
        .contains("820")
        .contains("480");

  }

  @Test
  @DisplayName("AC-45 a loan taken off the watch list is counted in the report")
  void aLoanTakenOffTheWatchListIsCounted() {

    janeRoe(true);
    final var reviewNumber = startReview();
    final var taskId = awaitTaskOf(reviewNumber, "LA-100001");

    as("bob").completeAssessLoanAtRisk(reviewNumber, taskId,
        new AssessLoanAtRiskInput(LoanDecision.TAKE_OFF_WATCH_LIST, "Arrears paid"));

    final var mail = awaitLetter(reviewNumber + "-PORTFOLIO_REVIEW_REPORT");
    assertThat(mail.data())
        .containsEntry("putOnWatchList", 0)
        .containsEntry("takenOffWatchList", 1);
    assertThat(register
        .findById("LA-100001")
        .orElseThrow()
        .isOnWatchList()).isFalse();
    awaitAggregate(reviews, reviewNumber, review -> review.getStatus() == ReviewStatus.FINISHED);

  }

  @Test
  @DisplayName("9.3 the form shows the earlier reviews of the loan, and the last known score is the one the earlier review found")
  void anEarlierReviewShowsInTheHistory() {

    janeRoe(false);
    final var first = startReview();
    as("bob").completeAssessLoanAtRisk(first, awaitTaskOf(first, "LA-100001"),
        new AssessLoanAtRiskInput(LoanDecision.NO_ACTION, null));
    awaitAggregate(reviews, first, review -> review.getStatus() == ReviewStatus.FINISHED);

    final var second = startReview();
    final var taskId = awaitTaskOf(second, "LA-100001");

    final var form = as("bob").getAssessLoanAtRiskForm(second, taskId);
    assertThat(form.oldScore()).as("the last known score is the one the first review found").isEqualTo(480);
    assertThat(form.history()).hasSize(1);
    assertThat(form
        .history()
        .getFirst()
        .reviewNumber()).isEqualTo(first);
    assertThat(form
        .history()
        .getFirst()
        .oldScore()).isEqualTo(820);
    assertThat(form
        .history()
        .getFirst()
        .newScore()).isEqualTo(480);
    assertThat(form
        .history()
        .getFirst()
        .decision()).isEqualTo(LoanDecision.NO_ACTION);

  }

}
