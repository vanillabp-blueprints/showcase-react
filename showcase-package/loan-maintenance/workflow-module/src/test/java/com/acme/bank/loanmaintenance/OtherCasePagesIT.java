package com.acme.bank.loanmaintenance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Predicate;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.client.HttpClientErrorException;

import com.acme.bank.loanmaintenance.api.client.LoanMaintenanceApi;
import com.acme.bank.loanmaintenance.api.client.model.AssessLoanAtRiskInput;
import com.acme.bank.loanmaintenance.api.client.model.LoanDecision;
import com.acme.bank.loanmaintenance.api.client.model.StartPortfolioReviewInput;
import com.acme.bank.loanmaintenance.model.AggregateRepository;
import com.acme.bank.loanmaintenance.model.ReviewStatus;
import com.acme.bank.loanmaintenance.model.ReviewedLoans;
import com.acme.bank.loanmaintenance.register.LoanRegisterEntries;
import com.acme.bank.loanmaintenance.register.LoanRegisterEntry;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;
import io.vanillabp.cockpit.gui.api.v1.client.model.Workflow;
import io.vanillabp.cockpit.gui.api.v1.client.model.WorkflowRetrieveMode;
import io.vanillabp.cockpit.gui.api.v1.client.model.WorkflowsRequest;

/**
 * The case page of a portfolio review and what the cockpit lists about it. The pages of an
 * overdraft request and a credit check are in the test of the same name in the module loan-approval.
 */
@DisplayName("Overdraft, credit check and portfolio review have their case pages and columns")
class OtherCasePagesIT extends ScenarioTest {

  @Autowired
  private AggregateRepository reviews;

  @Autowired
  private ReviewedLoans reviewedLoans;

  @Autowired
  private LoanRegisterEntries register;

  @Autowired
  private QuietCreditChecks creditChecks;

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  @Autowired
  private Clock clock;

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

  }

  @AfterEach
  void theCreditCheckIsQuietAgain() {

    creditChecks.staySilent();

  }

  private void twoLoans() {

    loan("LA-1", "C-100001", "Jane Roe", 820, false);
    loan("LA-2", "C-100002", "John Signing", 700, true);
    creditChecks.answerWith(Map.of("C-100001", 480, "C-100002", 690));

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
        .startPortfolioReview(new StartPortfolioReviewInput("Check the big ones"))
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

  private Workflow awaitCase(
      final String businessId,
      final Predicate<Workflow> condition) {

    await()
        .atMost(Duration.ofMinutes(1))
        .pollDelay(Duration.ZERO)
        .pollInterval(Duration.ofMillis(200))
        .until(() -> caseOf(businessId)
            .filter(condition)
            .isPresent());
    return caseOf(businessId).orElseThrow();

  }

  private Optional<Workflow> caseOf(
      final String businessId) {

    final var page = cockpit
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

  @Test
  @DisplayName("AC-39 a portfolio review which finished shows its end time, the final status Finished and a row per loan")
  void aFinishedReviewShowsEndTimeFinalStatusAndItsLoans() {

    twoLoans();
    final var number = startReview();
    final var taskId = awaitTaskOf(number, "LA-1");
    as("bob").completeAssessLoanAtRisk(number, taskId,
        new AssessLoanAtRiskInput(LoanDecision.PUT_ON_WATCH_LIST, "Score fell below 500"));

    awaitAggregate(reviews, number, review -> review.getStatus() == ReviewStatus.FINISHED);
    final var ended = awaitCase(number, workflow -> workflow.getEndedAt() != null);
    final var page = as("grace").getPortfolioReviewCase(number);
    assertThat(ended.getEndedAt()).as("the end time the page shows").isNotNull();
    assertThat(page.reviewNumber()).isEqualTo(number);
    assertThat(page.status().en()).isEqualTo("Finished");
    assertThat(page.status().de()).isEqualTo("Abgeschlossen");
    assertThat(page.kind().en()).isEqualTo("Requested");
    assertThat(page.requestedBy()).isEqualTo("grace");
    assertThat(page.reason()).isEqualTo("Check the big ones");
    assertThat(page.startedAt()).isNotNull();
    assertThat(page.finishedAt()).isNotNull();
    assertThat(page.loans()).hasSize(2);
    final var jane = page
        .loans()
        .stream()
        .filter(row -> "LA-1".equals(row.loanAccountNumber()))
        .findFirst()
        .orElseThrow();
    assertThat(jane.customerName()).isEqualTo("Jane Roe");
    assertThat(jane.oldScore()).isEqualTo(820);
    assertThat(jane.newScore()).isEqualTo(480);
    assertThat(jane.atRisk()).isTrue();
    assertThat(jane.decision()).isEqualTo(LoanDecision.PUT_ON_WATCH_LIST);
    assertThat(jane.decidedBy()).isEqualTo("bob");
    final var john = page
        .loans()
        .stream()
        .filter(row -> "LA-2".equals(row.loanAccountNumber()))
        .findFirst()
        .orElseThrow();
    assertThat(john.oldScore()).isEqualTo(700);
    assertThat(john.newScore()).isEqualTo(690);
    assertThat(john.atRisk()).isFalse();
    assertThat(john.decision()).as("no decision for a loan which is not at risk").isNull();
    assertThat(john.decidedBy()).isNull();

  }

  @Test
  @DisplayName("AC-39 a portfolio review with nothing to review shows its end time and the final status Nothing to review")
  void aReviewWithNothingToReviewShowsEndTimeAndFinalStatus() {

    final var number = startReview();

    awaitAggregate(reviews, number, review -> review.getStatus() == ReviewStatus.NOTHING_TO_REVIEW);
    final var ended = awaitCase(number, workflow -> workflow.getEndedAt() != null);
    final var page = as("bob").getPortfolioReviewCase(number);
    assertThat(ended.getEndedAt()).isNotNull();
    assertThat(page.status().en()).isEqualTo("Nothing to review");
    assertThat(page.loans()).isEmpty();

  }

  @Test
  @DisplayName("9.3 a review which still runs shows the loans without a new score and no end")
  void aRunningReviewShowsTheLoansWithoutNewScore() {

    loan("LA-1", "C-100001", "Jane Roe", 820, false);
    final var number = startReview();

    awaitAggregate(reviews, number, review -> review.getLoansSelected() == 1);
    final var page = as("grace").getPortfolioReviewCase(number);

    assertThat(page.status().en()).isEqualTo("Running");
    assertThat(page.finishedAt()).isNull();
    assertThat(page.loans()).hasSize(1);
    assertThat(page.loans().getFirst().newScore()).isNull();
    assertThat(page.loans().getFirst().atRisk()).isFalse();

  }

  @Test
  @DisplayName("11.5 the case list of a portfolio review has kind, number of loans, loans at risk and status")
  void theCaseListColumnsAreReported() {

    twoLoans();
    final var number = startReview();
    final var taskId = awaitTaskOf(number, "LA-1");

    final var shown = awaitCase(number, workflow -> Integer.valueOf(1).equals(workflow
        .getDetails()
        .get("loansAtRisk")));

    assertThat(shown.getDetails())
        .containsEntry("kind", Map.of("en", "Requested", "de", "Angefordert"))
        .containsEntry("loans", 2)
        .containsEntry("loansAtRisk", 1)
        .containsEntry("status", Map.of("en", "Running", "de", "Läuft"));
    as("bob").completeAssessLoanAtRisk(number, taskId, new AssessLoanAtRiskInput(LoanDecision.NO_ACTION, "Fine"));
    awaitAggregate(reviews, number, review -> review.getStatus() == ReviewStatus.FINISHED);

  }

  @Test
  @DisplayName("11.5 the portfolio review page is for risk managers and the risk team, and an unknown review is not found")
  void thePageIsNotForEverybody() {

    final var number = startReview();

    assertThat(as("bob").getPortfolioReviewCase(number).reviewNumber()).isEqualTo(number);
    assertThatThrownBy(() -> as("alice").getPortfolioReviewCase(number))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThatThrownBy(() -> as("john").getPortfolioReviewCase(number))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThatThrownBy(() -> as("grace").getPortfolioReviewCase("PR-0000-000000"))
        .isInstanceOf(HttpClientErrorException.NotFound.class);

  }

}
