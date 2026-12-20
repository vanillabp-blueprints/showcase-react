package com.acme.bank.loanmaintenance;

import static com.acme.bank.loanmaintenance.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;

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

import io.vanillabp.cockpit.devshell.simulator.api.client.SimulatorApi;

/**
 * What the cockpit knows about the task "Assess loan at risk" for search and for readers: the
 * text to search holds no phone number, a draft stays on the task, and whoever worked on the task
 * may read it after leaving the group. The credit check is a stand-in with the scores of the test.
 */
@DisplayName("The cockpit finds a loan task by customer and number, drafts stay private and earlier workers may still read it")
class CockpitDetailsIT extends ScenarioTest {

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

  private final SimulatorApi cockpitReports = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(SimulatorApi.class);

  @BeforeEach
  void noReviewRunsAndTheRegisterHoldsOneLoan() {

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
    register.save(LoanRegisterEntry
        .builder()
        .loanAccountNumber("LA-1")
        .loanRequestNumber("LR-2026-000123")
        .customerNumber("C-100001")
        .customerName("Jane Roe")
        .amount(new BigDecimal("25000.00"))
        .termMonths(60)
        .payoutDate(LocalDate.now(clock).minusMonths(20))
        .scoreAtPayout(820)
        .lastKnownScore(820)
        .onWatchList(false)
        .build());
    creditChecks.answerWith(Map.of("C-100001", 480));

  }

  @AfterEach
  void theCreditCheckIsQuietAgain() {

    creditChecks.staySilent();

  }

  private static LoanMaintenanceApi as(
      final String user) {

    return CockpitUsers.callingAs(user, PORT);

  }

  private String taskOfNewReview(
      final String[] reviewNumber) {

    reviewNumber[0] = as("grace")
        .startPortfolioReview(new StartPortfolioReviewInput("Check"))
        .reviewNumber();
    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> openTaskOf(reviewNumber[0]) != null);
    return openTaskOf(reviewNumber[0]);

  }

  private String openTaskOf(
      final String reviewNumber) {

    try {
      return as("bob")
          .openAssessLoanAtRisk(reviewNumber, "LA-1")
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

  @Test
  @DisplayName("AC-49 the task Assess loan at risk is found by customer name, customer number, loan account and review number, and holds no phone number")
  void theTaskIsFoundByCustomerAndNumbers() {

    final var review = new String[1];
    final var taskId = taskOfNewReview(review);

    final var report = awaitReport(taskId, found -> found.get("detailsFulltextSearch") != null);

    assertThat((String) report.get("detailsFulltextSearch"))
        .contains("Jane Roe")
        .contains("C-100001")
        .contains("LA-1")
        .contains(review[0])
        .doesNotContain("+43");

  }

  @Test
  @DisplayName("AC-48 a saved draft of Assess loan at risk is on the task only, and whoever opens the task next sees it")
  void aDraftIsOnTheTaskOnly() {

    final var review = new String[1];
    final var taskId = taskOfNewReview(review);

    as("bob").saveAssessLoanAtRiskDraft(review[0], taskId,
        new AssessLoanAtRiskInput(LoanDecision.NO_ACTION, "SECRET-DRAFT-NOTE"));

    final var row = reviewedLoans.findById(ReviewedLoan.idOf(review[0], "LA-1")).orElseThrow();
    assertThat(row.getComment()).as("the decision of the loan is not the draft").isNull();
    assertThat(row.getDecision()).isNull();
    assertThat(String.valueOf(as("grace").getPortfolioReviewCase(review[0]))).doesNotContain("SECRET-DRAFT-NOTE");
    assertThat(String.valueOf(awaitReport(taskId, found -> found.get("details") != null)))
        .doesNotContain("SECRET-DRAFT-NOTE");
    assertThat(as("carol")
        .getAssessLoanAtRiskForm(review[0], taskId)
        .comment()).isEqualTo("SECRET-DRAFT-NOTE");

  }

  @Test
  @DisplayName("AC-47 whoever completed the task is admitted in the cockpit, and somebody who left RISK_TEAM reads the done task but cannot change it")
  void aFormerWorkerReadsTheDoneTask() {

    final var review = new String[1];
    final var taskId = taskOfNewReview(review);
    as("bob").completeAssessLoanAtRisk(review[0], taskId,
        new AssessLoanAtRiskInput(LoanDecision.PUT_ON_WATCH_LIST, "Score fell below 500"));
    awaitAggregate(reviews, review[0], found -> found.getStatus() == ReviewStatus.FINISHED);
    // John has no group at all: he stands for bob after bob left RISK_TEAM. The simulator cannot change a group while it runs.
    final var id = ReviewedLoan.idOf(review[0], "LA-1");
    final var loan = reviewedLoans.findById(id).orElseThrow();
    loan.recordWork("john");
    reviewedLoans.save(loan);

    final var report = awaitReport(taskId, found -> found.get("admittedUsers") != null);
    assertThat(report.get("admittedUsers")).isEqualTo(List.of("bob"));
    final var form = as("john").getAssessLoanAtRiskForm(review[0], taskId);
    assertThat(form.readOnly()).isTrue();
    assertThat(form.comment()).isEqualTo("Score fell below 500");
    assertThat(form.decision()).isEqualTo(LoanDecision.PUT_ON_WATCH_LIST);
    assertThatThrownBy(() -> as("john").saveAssessLoanAtRiskDraft(review[0], taskId,
        new AssessLoanAtRiskInput(LoanDecision.NO_ACTION, "late")))
            .isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThatThrownBy(() -> as("lea").getAssessLoanAtRiskForm(review[0], taskId))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);

  }

}
