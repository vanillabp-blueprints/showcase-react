package com.acme.bank.loanmaintenance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.client.HttpClientErrorException;

import com.acme.bank.loanmaintenance.api.client.model.StartPortfolioReviewInput;
import com.acme.bank.loanmaintenance.model.Aggregate;
import com.acme.bank.loanmaintenance.model.AggregateRepository;
import com.acme.bank.loanmaintenance.model.ReviewKind;
import com.acme.bank.loanmaintenance.model.ReviewStatus;
import com.acme.bank.loanmaintenance.model.ReviewedLoans;
import com.acme.bank.loanmaintenance.register.LoanRegisterEntries;
import com.acme.bank.loanmaintenance.register.LoanRegisterEntry;

@DisplayName("A risk manager starts a portfolio review, or it starts every month")
class PortfolioStartIT extends ScenarioTest {

  @Autowired
  private AggregateRepository reviews;

  @Autowired
  private ReviewedLoans reviewedLoans;

  @Autowired
  private LoanRegisterEntries register;

  @Autowired
  private Clock clock;

  /** The API of the module, called as the button in the header calls it: grace is logged in. */
  private final com.acme.bank.loanmaintenance.api.client.LoanMaintenanceApi module = CockpitUsers.callingAs("grace", PORT);

  /**
   * A review which runs holds its loans and stops the next requested one. These tests start
   * several reviews, and every one of them has to find the module as it was before: no review
   * runs, and the register holds only what the test puts into it.
   */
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

  private LoanRegisterEntry loan(
      final String loanAccountNumber,
      final LocalDate lastReviewDate,
      final boolean onWatchList) {

    return LoanRegisterEntry
        .builder()
        .loanAccountNumber(loanAccountNumber)
        .loanRequestNumber("LR-2026-000123")
        .customerNumber("C-100001")
        .customerName("Jane Roe")
        .amount(new BigDecimal("25000.00"))
        .termMonths(60)
        .payoutDate(LocalDate.now(clock).minusMonths(20))
        .scoreAtPayout(820)
        .lastReviewDate(lastReviewDate)
        .lastKnownScore(820)
        .onWatchList(onWatchList)
        .build();

  }

  private static String account() {

    return "LA-IT-" + UUID.randomUUID();

  }

  private List<String> loansOf(
      final Aggregate review) {

    return reviewedLoans
        .findByReviewNumber(review.getReviewNumber())
        .stream()
        .map(loan -> loan.getLoanAccountNumber())
        .toList();

  }

  private Aggregate awaitStarted(
      final String number) {

    return awaitAggregate(reviews, number,
        found -> (found.getStatus() == ReviewStatus.NOTHING_TO_REVIEW) || (found.getLoansSelected() > 0));

  }

  private static StartPortfolioReviewInput reasonOf(
      final String reason) {

    return new StartPortfolioReviewInput(reason);

  }

  @Test
  @DisplayName("AC-42 the scheduled review takes the loan reviewed 13 months ago and the one on the watch list reviewed 2 months ago, not the one reviewed 2 weeks ago")
  void theScheduledReviewTakesTheLoansOfTheRule() {

    final var today = LocalDate.now(clock);
    final var old = account();
    final var watched = account();
    final var recent = account();
    register.saveAll(List.of(
        loan(old, today.minusMonths(13), false),
        loan(watched, today.minusMonths(2), true),
        loan(recent, today.minusWeeks(2), false)));

    final var review = await()
        .atMost(SCHEDULER_TIMEOUT)
        .pollInterval(Duration.ofMillis(500))
        .until(() -> reviews
            .findAll()
            .stream()
            .filter(found -> found.getKind() == ReviewKind.SCHEDULED)
            .filter(found -> loansOf(found).contains(old))
            .findFirst(), found -> found.isPresent())
        .orElseThrow();

    assertThat(loansOf(review)).containsExactlyInAnyOrder(old, watched);
    assertThat(reviewedLoans.findAll().stream().map(found -> found.getLoanAccountNumber())).doesNotContain(recent);
    assertThat(review.getRequestedBy()).as("a scheduled review is done by the system").isEqualTo("system");
    assertThat(review.getReason()).isNull();

  }

  @Test
  @DisplayName("AC-42 a scheduled review of a register without a loan which is due ends with 'Nothing to review'")
  void aScheduledReviewWithoutDueLoansHasNothingToReview() {

    register.save(loan(account(), LocalDate.now(clock).minusWeeks(2), false));

    final var review = await()
        .atMost(SCHEDULER_TIMEOUT)
        .pollInterval(Duration.ofMillis(500))
        .until(() -> reviews
            .findAll()
            .stream()
            .filter(found -> found.getKind() == ReviewKind.SCHEDULED)
            .filter(found -> found.getStatus() == ReviewStatus.NOTHING_TO_REVIEW)
            .findFirst(), found -> found.isPresent())
        .orElseThrow();

    assertThat(review.getReviewNumber()).matches("PR-[0-9]{4}-[0-9]{6}");
    assertThat(review.getFinishedAt()).isNotNull();

  }

  @Test
  @DisplayName("AC-43 grace presses 'Start portfolio review' with a reason: a requested review of all loans starts and records grace and the reason")
  void aRequestedReviewTakesAllLoansAndRecordsWhoAndWhy() {

    final var first = account();
    final var second = account();
    final var third = account();
    register.saveAll(List.of(
        loan(first, null, false),
        loan(second, LocalDate.now(clock).minusDays(3), false),
        loan(third, LocalDate.now(clock).minusMonths(30), true)));

    final var number = module
        .startPortfolioReview(reasonOf("The rating of the real estate market changed"))
        .reviewNumber();

    assertThat(number).matches("PR-" + LocalDate.now(clock).getYear() + "-[0-9]{6}");
    final var review = awaitStarted(number);
    assertThat(review.getKind()).isEqualTo(ReviewKind.REQUESTED);
    assertThat(review.getRequestedBy()).isEqualTo("grace");
    assertThat(review.getReason()).isEqualTo("The rating of the real estate market changed");
    assertThat(review.getStartedAt()).isNotNull();
    assertThat(review.getStatus()).isEqualTo(ReviewStatus.RUNNING);
    assertThat(review.getFinishedAt()).isNull();
    assertThat(loansOf(review)).containsExactlyInAnyOrder(first, second, third);

  }

  @Test
  @DisplayName("AC-43 a second press while the requested review runs is refused with the message of the requirement")
  void aSecondPressWhileItRunsIsRefused() {

    register.save(loan(account(), null, false));
    final var number = module
        .startPortfolioReview(reasonOf("First"))
        .reviewNumber();
    awaitStarted(number);

    assertThatThrownBy(() -> module.startPortfolioReview(reasonOf("Second")))
        .isInstanceOf(HttpClientErrorException.Conflict.class);

    assertThat(reviews.findAll().stream().filter(found -> found.getKind() == ReviewKind.REQUESTED)
        .filter(found -> found.getStatus() == ReviewStatus.RUNNING)).hasSize(1);

  }

  @Test
  @DisplayName("AC-43 a requested review can start again once the one before is over")
  void aRequestedReviewStartsAgainWhenTheOneBeforeIsOver() {

    final var first = module
        .startPortfolioReview(reasonOf("First"))
        .reviewNumber();
    awaitAggregate(reviews, first, found -> found.getStatus() == ReviewStatus.NOTHING_TO_REVIEW);

    final var second = module
        .startPortfolioReview(reasonOf("Second"))
        .reviewNumber();

    assertThat(second).isNotEqualTo(first);
    assertThat(awaitAggregate(reviews, second, found -> found.getStatus() == ReviewStatus.NOTHING_TO_REVIEW).getReason())
        .isEqualTo("Second");

  }

  @Test
  @DisplayName("AC-43 9.3 a loan which is part of another running review is skipped")
  void aLoanOfAnotherRunningReviewIsSkipped() {

    final var taken = account();
    register.save(loan(taken, null, false));
    final var firstNumber = module
        .startPortfolioReview(reasonOf("First"))
        .reviewNumber();
    awaitStarted(firstNumber);
    // A requested review is refused while another requested one runs. The first review is
    // turned into a scheduled one, which still runs and still holds its loan, so the second
    // review can start and has to skip that loan.
    final var added = account();
    register.save(loan(added, null, false));
    final var stillRunning = reviews.findById(firstNumber).orElseThrow();
    stillRunning.setKind(ReviewKind.SCHEDULED);
    reviews.save(stillRunning);

    final var secondNumber = module
        .startPortfolioReview(reasonOf("Second"))
        .reviewNumber();

    final var second = awaitStarted(secondNumber);
    assertThat(loansOf(second)).containsExactly(added);
    assertThat(loansOf(reviews.findById(firstNumber).orElseThrow())).containsExactly(taken);

  }

  @Test
  @DisplayName("AC-46 an empty register ends the review at once with the status 'Nothing to review'")
  void anEmptyRegisterEndsTheReviewAtOnce() {

    final var number = module
        .startPortfolioReview(reasonOf("Nothing paid out yet"))
        .reviewNumber();

    final var review = awaitAggregate(reviews, number, found -> found.getStatus() == ReviewStatus.NOTHING_TO_REVIEW);
    assertThat(review.getKind()).isEqualTo(ReviewKind.REQUESTED);
    assertThat(review.getRequestedBy()).isEqualTo("grace");
    assertThat(review.getFinishedAt()).isNotNull();
    assertThat(loansOf(review)).isEmpty();

  }

  @Test
  @DisplayName("AC-43 the reason is required and has at most 200 characters")
  void theReasonIsRequiredAndShort() {

    assertThatThrownBy(() -> module.startPortfolioReview(reasonOf("   ")))
        .isInstanceOf(HttpClientErrorException.BadRequest.class)
        .hasMessageContaining("MISSING");
    assertThatThrownBy(() -> module.startPortfolioReview(reasonOf("x".repeat(201))))
        .isInstanceOf(HttpClientErrorException.BadRequest.class)
        .hasMessageContaining("TOO_LONG");

    final var number = module
        .startPortfolioReview(reasonOf("x".repeat(200)))
        .reviewNumber();

    assertThat(awaitAggregate(reviews, number).getReason()).hasSize(200);

  }

  @ParameterizedTest(name = "{0}")
  @ValueSource(strings = { "alice", "lea", "bob", "carol", "john" })
  @DisplayName("AC-43 only members of RISK_MANAGERS start a review, everybody else gets 403")
  void onlyRiskManagersStartAReview(
      final String user) {

    final var other = CockpitUsers.callingAs(user, PORT);

    assertThatThrownBy(() -> other.startPortfolioReview(reasonOf("Not allowed")))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);

    assertThat(reviews.findAll().stream().filter(found -> "Not allowed".equals(found.getReason()))).isEmpty();

  }

  @Test
  @DisplayName("AC-43 nobody logged in gets 403")
  void nobodyLoggedInGets403() {

    final var nobody = CockpitUsers.callingAs(null, PORT);

    assertThatThrownBy(() -> nobody.startPortfolioReview(reasonOf("Not allowed")))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);

  }

}
