package com.acme.bank.loanapproval;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;

import com.acme.bank.loanapproval.api.client.model.WithdrawInput;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanmaintenance.api.client.model.AssessLoanAtRiskInput;
import com.acme.bank.loanmaintenance.api.client.model.LoanDecision;
import com.acme.bank.loanmaintenance.api.client.model.StartPortfolioReviewInput;
import com.acme.bank.loanmaintenance.model.ReviewStatus;
import com.acme.bank.loanmaintenance.model.ReviewedLoans;
import com.acme.bank.loanmaintenance.register.LoanRegisterEntries;
import com.acme.bank.testdriver.loanapproval.ProcessDriver;
import com.acme.bank.testdriver.loanapproval.ProcessState;

/**
 * Whole journeys of the service, with both workflow modules in one application and every system
 * around it simulated: the people act through the API of the modules as their forms do, the
 * simulated systems answer, and the clock is the one of the short durations of the tests.
 */
@DisplayName("The service runs end to end across both workflow modules")
class EndToEndIT extends ScenarioTest {

  @Autowired
  private ProcessDriver driver;

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private com.acme.bank.loanmaintenance.model.AggregateRepository reviews;

  @Autowired
  private ReviewedLoans reviewedLoans;

  @Autowired
  private LoanRegisterEntries register;

  @Autowired
  private PlatformTransactionManager transactionManager;

  /** The review takes every loan of the register, so each journey starts with an empty one. */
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

  @Test
  @DisplayName("AC-36 AC-44 AC-45 a loan goes from the request to the payout, the register of loan-maintenance, a portfolio review and the decision of the risk team")
  void aLoanLivesThroughBothModules() {

    final var scenario = driver.advanceTo(ProcessState.LOAN_PAID_OUT, CockpitUsers.cookieOf("alice"));

    final var paidOut = awaitAggregate(loanRequests, scenario.getCaseId(),
        found -> found.getStatus() == LoanRequestStatus.PAID_OUT);
    final var entry = register
        .findById(paidOut.getLoanAccountNumber())
        .orElseThrow();
    assertThat(entry.getLoanRequestNumber()).isEqualTo(scenario.getCaseId());
    assertThat(entry.isOnWatchList()).isFalse();

    final var maintenance = CockpitUsers.callingMaintenanceAs("grace", PORT);
    final var reviewNumber = maintenance
        .startPortfolioReview(new StartPortfolioReviewInput("End to end"))
        .reviewNumber();
    // A loan of another journey may be paid out meanwhile and be part of the review: the risk team
    // assesses every loan at risk, until the review is finished.
    await()
        .atMost(Duration.ofMinutes(2))
        .pollInterval(Duration.ofMillis(300))
        .until(() -> assessOpenTasksAndTellIfFinished(reviewNumber));

    awaitAggregate(reviews, reviewNumber, review -> review.getStatus() == ReviewStatus.FINISHED);
    final var reviewed = register
        .findById(entry.getLoanAccountNumber())
        .orElseThrow();
    assertThat(reviewed.isOnWatchList()).isTrue();
    assertThat(reviewed.getLastKnownScore()).isEqualTo(480);

  }

  @Test
  @DisplayName("AC-17 a customer with a low score is rejected with a letter and the loan never reaches the register")
  void aLowScoreEndsWithARejection() {

    final var stored = new StoredLoanRequests(loanRequests, transactionManager);
    final var number = new LoanRequestsWithCompleteDocuments(stored, PORT).of("C-100006");

    final var rejected = awaitAggregate(loanRequests, number,
        found -> found.getStatus() == LoanRequestStatus.REJECTED);

    assertThat(rejected.getRejectionReason()).isEqualTo("CREDIT_SCORE_TOO_LOW");
    assertThat(rejected.getLoanAccountNumber()).isNull();
    assertThat(register.findAll()).noneMatch(entry -> number.equals(entry.getLoanRequestNumber()));

  }

  @Test
  @DisplayName("AC-37 an advisor withdraws a new loan request, the call task closes and nothing reaches the register")
  void aWithdrawnRequestLeavesNothingBehind() {

    final var scenario = driver.advanceTo(ProcessState.LOAN_REQUESTED, CockpitUsers.cookieOf("alice"));

    CockpitUsers
        .callingAs("alice", PORT)
        .withdrawLoanRequest(scenario.getCaseId(), new WithdrawInput("The customer changed his mind"));

    final var withdrawn = awaitAggregate(loanRequests, scenario.getCaseId(),
        found -> found.getStatus() == LoanRequestStatus.WITHDRAWN);
    assertThat(withdrawn.isOpen()).isFalse();
    assertThat(register.findAll()).noneMatch(entry -> scenario.getCaseId().equals(entry.getLoanRequestNumber()));

  }

  private boolean assessOpenTasksAndTellIfFinished(
      final String reviewNumber) {

    final var review = reviews.findById(reviewNumber).orElseThrow();
    for (final var loanAccountNumber : review.getLoanAccountNumbers()) {
      final var taskId = openAssessmentOf(reviewNumber, loanAccountNumber);
      if (taskId != null) {
        CockpitUsers
            .callingMaintenanceAs("bob", PORT)
            .completeAssessLoanAtRisk(reviewNumber, taskId,
                new AssessLoanAtRiskInput(LoanDecision.PUT_ON_WATCH_LIST, "Score fell from 820 to 480"));
      }
    }
    return review.getStatus() == ReviewStatus.FINISHED;

  }

  private String openAssessmentOf(
      final String reviewNumber,
      final String loanAccountNumber) {

    try {
      return CockpitUsers
          .callingMaintenanceAs("bob", PORT)
          .openAssessLoanAtRisk(reviewNumber, loanAccountNumber)
          .taskId();
    } catch (org.springframework.web.client.HttpClientErrorException.NotFound notOpen) {
      return null;
    }

  }

}
