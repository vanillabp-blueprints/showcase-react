package com.acme.bank.loanmaintenance;

import static com.acme.bank.loanmaintenance.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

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

/**
 * The part of the portfolio review which lives in this module: the scores which a credit check
 * brings, the loans at risk, the task of the risk team and the report. The credit check is a
 * stand-in which answers with the scores of the test. The review with the real credit check and the
 * simulated agency is in the tests of loan-approval.
 */
@DisplayName("Loans at risk of a portfolio review are assessed and the review is reported")
class AssessLoanAtRiskIT extends ScenarioTest {

  @Autowired
  private AggregateRepository reviews;

  @Autowired
  private ReviewedLoans reviewedLoans;

  @Autowired
  private LoanRegisterEntries register;

  @Autowired
  private QuietCreditChecks creditChecks;

  @Autowired
  private Clock clock;

  private final CorrespondenceApi letters = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(CorrespondenceApi.class);

  @BeforeEach
  void noReviewRunsAndTheRegisterHoldsTwoLoans() {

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
    loan("LA-1", "C-100001", "Jane Roe", 820, false);
    loan("LA-2", "C-100002", "John Signing", 700, true);
    creditChecks.answerWith(Map.of("C-100001", 480, "C-100002", 690));

  }

  @AfterEach
  void theCreditCheckIsQuietAgain() {

    creditChecks.staySilent();

  }

  private void loan(
      final String account,
      final String customerNumber,
      final String customerName,
      final int score,
      final boolean onWatchList) {

    register.save(LoanRegisterEntry
        .builder()
        .loanAccountNumber(account)
        .loanRequestNumber("LR-2026-000123")
        .customerNumber(customerNumber)
        .customerName(customerName)
        .amount(new BigDecimal("25000.00"))
        .termMonths(60)
        .payoutDate(LocalDate.now(clock).minusMonths(20))
        .scoreAtPayout(score)
        .lastKnownScore(score)
        .onWatchList(onWatchList)
        .build());

  }

  private static LoanMaintenanceApi as(
      final String user) {

    return CockpitUsers.callingAs(user, PORT);

  }

  private String startReview() {

    return as("grace")
        .startPortfolioReview(new StartPortfolioReviewInput("Check"))
        .reviewNumber();

  }

  private String awaitTaskOf(
      final String reviewNumber,
      final String account) {

    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> openTaskOf(reviewNumber, account) != null);
    return openTaskOf(reviewNumber, account);

  }

  private String openTaskOf(
      final String reviewNumber,
      final String account) {

    try {
      return as("bob")
          .openAssessLoanAtRisk(reviewNumber, account)
          .taskId();
    } catch (HttpClientErrorException.NotFound notOpen) {
      return null;
    }

  }

  @Test
  @DisplayName("AC-44 the loan which fell opens the task, the loan which did not fall is recorded without one")
  void onlyTheLoanWhichFellNeedsTheRiskTeam() {

    final var number = startReview();

    final var taskId = awaitTaskOf(number, "LA-1");

    final var done = awaitAggregate(reviewedLoans, ReviewedLoan.idOf(number, "LA-2"), loan -> loan.getReviewedAt() != null);
    assertThat(done.isAtRisk()).isFalse();
    assertThat(done.getTaskId()).isNull();
    assertThat(openTaskOf(number, "LA-2")).isNull();
    assertThat(openTaskOf(number, null)).isEqualTo(taskId);
    final var form = as("bob").getAssessLoanAtRiskForm(number, taskId);
    assertThat(form.oldScore()).isEqualTo(820);
    assertThat(form.newScore()).isEqualTo(480);
    assertThat(creditChecks
        .asked()
        .stream()
        .filter(asked -> number.equals(asked.caseNumber()))
        .count()).as("one credit check per loan").isEqualTo(2);

  }

  @Test
  @DisplayName("AC-45 the decision goes into the register, the report counts it and the review is Finished")
  void theDecisionEndsTheReviewWithItsReport() {

    final var number = startReview();
    final var taskId = awaitTaskOf(number, "LA-1");

    as("bob").saveAssessLoanAtRiskDraft(number, taskId, new AssessLoanAtRiskInput(LoanDecision.NO_ACTION, "draft"));
    assertThat(as("carol")
        .getAssessLoanAtRiskForm(number, taskId)
        .comment()).isEqualTo("draft");
    as("bob").completeAssessLoanAtRisk(number, taskId,
        new AssessLoanAtRiskInput(LoanDecision.PUT_ON_WATCH_LIST, " Score fell below 500 "));

    awaitAggregate(reviews, number, review -> review.getStatus() == ReviewStatus.FINISHED);
    final var jane = register.findById("LA-1").orElseThrow();
    assertThat(jane.isOnWatchList()).isTrue();
    assertThat(jane.getLastKnownScore()).isEqualTo(480);
    assertThat(jane.getLastReviewDate()).isEqualTo(LocalDate.now(clock));
    final var john = register.findById("LA-2").orElseThrow();
    assertThat(john.isOnWatchList()).as("a loan which was not at risk keeps its flag").isTrue();
    assertThat(john.getLastKnownScore()).isEqualTo(690);
    final var row = reviewedLoans.findById(ReviewedLoan.idOf(number, "LA-1")).orElseThrow();
    assertThat(row.getComment()).isEqualTo("Score fell below 500");
    assertThat(row.getDecidedBy()).isEqualTo("bob");
    final var mail = letters.letter(number + "-PORTFOLIO_REVIEW_REPORT");
    assertThat(mail.recipientId()).isEqualTo("RISK_MANAGERS");
    assertThat(mail.data())
        .containsEntry("reviewedLoans", 2)
        .containsEntry("loansAtRisk", 1)
        .containsEntry("putOnWatchList", 1)
        .containsEntry("takenOffWatchList", 0);
    assertThat(as("bob")
        .getAssessLoanAtRiskForm(number, taskId)
        .readOnly()).as("a done task is read only").isTrue();
    assertThatThrownBy(() -> as("bob").saveAssessLoanAtRiskDraft(number, taskId,
        new AssessLoanAtRiskInput(LoanDecision.NO_ACTION, "late")))
            .isInstanceOf(HttpClientErrorException.class);

  }

  @Test
  @DisplayName("11.3 a risk manager who is not in the risk team may not work on the task")
  void onlyTheRiskTeamWorksOnTheTask() {

    final var number = startReview();
    final var taskId = awaitTaskOf(number, "LA-1");

    assertThatThrownBy(() -> as("grace").getAssessLoanAtRiskForm(number, taskId))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThatThrownBy(() -> as("grace").openAssessLoanAtRisk(number, null))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThatThrownBy(() -> as("bob").getAssessLoanAtRiskForm(number, "no-such-task"))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    assertThatThrownBy(() -> as("bob").completeAssessLoanAtRisk(number, taskId,
        new AssessLoanAtRiskInput(null, null)))
        .isInstanceOf(HttpClientErrorException.BadRequest.class);

  }

  @Test
  @DisplayName("11.3 a loan on the watch list can be taken off it, and the report counts it")
  void aLoanIsTakenOffTheWatchList() {

    creditChecks.answerWith(Map.of("C-100001", 800, "C-100002", 480));
    final var number = startReview();
    final var taskId = awaitTaskOf(number, "LA-2");

    as("bob").completeAssessLoanAtRisk(number, taskId,
        new AssessLoanAtRiskInput(LoanDecision.TAKE_OFF_WATCH_LIST, "Arrears paid"));

    awaitAggregate(reviews, number, review -> review.getStatus() == ReviewStatus.FINISHED);
    assertThat(register.findById("LA-2").orElseThrow().isOnWatchList()).isFalse();
    assertThat(letters
        .letter(number + "-PORTFOLIO_REVIEW_REPORT")
        .data()).containsEntry("takenOffWatchList", 1);

  }

}
