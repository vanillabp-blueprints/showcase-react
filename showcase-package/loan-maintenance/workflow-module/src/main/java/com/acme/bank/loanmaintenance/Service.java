package com.acme.bank.loanmaintenance;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.externalsystems.correspondence.Correspondence;
import com.acme.bank.externalsystems.correspondence.Letter;
import com.acme.bank.externalsystems.correspondence.Recipient;
import com.acme.bank.externalsystems.correspondence.Template;
import com.acme.bank.interaction.CreditCheckAnswer;
import com.acme.bank.interaction.CreditCheckAnswers;
import com.acme.bank.interaction.CreditCheckAsked;
import com.acme.bank.interaction.CreditChecks;
import com.acme.bank.loanmaintenance.config.LoanMaintenanceAutoConfiguration;
import com.acme.bank.loanmaintenance.model.Aggregate;
import com.acme.bank.loanmaintenance.model.AggregateRepository;
import com.acme.bank.loanmaintenance.model.LoanDecision;
import com.acme.bank.loanmaintenance.model.ReviewCounter;
import com.acme.bank.loanmaintenance.model.ReviewCounters;
import com.acme.bank.loanmaintenance.model.ReviewKind;
import com.acme.bank.loanmaintenance.model.ReviewStatus;
import com.acme.bank.loanmaintenance.model.ReviewedLoan;
import com.acme.bank.loanmaintenance.model.ReviewedLoans;
import com.acme.bank.loanmaintenance.register.LoanRegisterEntries;
import com.acme.bank.loanmaintenance.review.LoanRiskRules;
import com.acme.bank.loanmaintenance.review.LoanSelectionRules;
import com.acme.bank.loanmaintenance.review.ReviewRefusedException;
import com.acme.bank.loanmaintenance.review.ReviewRequestRules;
import com.acme.bank.loanmaintenance.review.ReviewStillRunningException;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the module. It never touches VanillaBP: the process is reached through
 * {@link Workflow}, and the BPMS reaches the module through {@link WorkflowTaskHandler}. The credit
 * checks of the loans answer through {@link CreditCheckAnswers}.
 */
@Slf4j
@org.springframework.stereotype.Service
@Transactional
public class Service implements CreditCheckAnswers {

  /** The user of a review which no person started. */
  static final String SYSTEM = "system";

  /** The mailbox of the risk managers, which gets the report of a review. */
  static final String RISK_MANAGERS_MAILBOX = "RISK_MANAGERS";

  @Autowired
  private AggregateRepository reviews;

  @Autowired
  private ReviewCounters counters;

  @Autowired
  private ReviewedLoans reviewedLoans;

  @Autowired
  private LoanRegisterEntries register;

  @Autowired
  private Workflow workflow;

  /** The credit check of a loan, which loan-approval implements. */
  @Autowired
  private CreditChecks creditChecks;

  @Autowired
  private Correspondence correspondence;

  @Autowired
  private Clock clock;

  /**
   * The id of this workflow module, as the cockpit knows it.
   *
   * @return The id.
   */
  public String moduleId() {

    return LoanMaintenanceAutoConfiguration.WORKFLOW_MODULE_ID;

  }

  /**
   * A risk manager asks for a portfolio review. The review takes its number and starts at "Portfolio
   * review requested". While another requested review runs, nothing starts.
   *
   * @param reason      Why the risk manager asks for it.
   * @param requestedBy The risk manager, the user the cockpit says is logged in.
   * @return The number of the new review.
   * @throws ReviewRefusedException      If the reason is missing or too long.
   * @throws ReviewStillRunningException If a requested review runs.
   */
  public String request(
      final String reason,
      final String requestedBy) {

    final var problems = ReviewRequestRules.problemsOf(reason);
    if (!problems.isEmpty()) {
      throw new ReviewRefusedException(problems);
    }

    final var startedAt = OffsetDateTime.now(clock);
    final var counter = lockedCounterOf(startedAt.getYear());
    // The counter is locked, so a second press waits here until the first review is taken.
    if (reviews.existsByKindAndStatus(ReviewKind.REQUESTED, ReviewStatus.RUNNING)) {
      throw new ReviewStillRunningException();
    }

    final var review = Aggregate
        .builder()
        .reviewNumber(nextNumber(counter))
        .kind(ReviewKind.REQUESTED)
        .status(ReviewStatus.RUNNING)
        .requestedBy(requestedBy)
        .reason(reason.strip())
        .startedAt(startedAt)
        .build();

    workflow.requested(review);

    log.info("Portfolio review '{}' was requested by '{}': {}", review.getReviewNumber(), requestedBy, review.getReason());

    return review.getReviewNumber();

  }

  /**
   * The schedule fired: the review of the month starts. Nobody asked for it, so the system is the
   * user and there is no reason.
   *
   * @return The aggregate of the new review. VanillaBP saves it before the process goes on.
   */
  public Aggregate scheduled() {

    final var startedAt = OffsetDateTime.now(clock);
    final var review = Aggregate
        .builder()
        .reviewNumber(nextNumber(lockedCounterOf(startedAt.getYear())))
        .kind(ReviewKind.SCHEDULED)
        .status(ReviewStatus.RUNNING)
        .requestedBy(SYSTEM)
        .startedAt(startedAt)
        .build();

    log.info("The scheduled portfolio review '{}' starts", review.getReviewNumber());

    return review;

  }

  /**
   * "Select loans for review": the review takes the loans of the rule of its kind (see
   * {@link LoanSelectionRules}) and holds them. A register without a loan which is due ends the
   * review at once with the status "Nothing to review". A task which is delivered twice selects
   * once: the loans of the first run are held by this review, and a second run would find none.
   *
   * @param review The review.
   */
  public void selectLoans(
      final Aggregate review) {

    if ((review.getStatus() != ReviewStatus.RUNNING) || reviewedLoans.existsByReviewNumber(review.getReviewNumber())) {
      log.info("Portfolio review '{}' selected its loans before", review.getReviewNumber());
      return;
    }

    final var heldByOtherReview = new HashSet<>(reviewedLoans.loanAccountNumbersOfReviews(ReviewStatus.RUNNING));
    final var selected = LoanSelectionRules.select(review.getKind(), register.allLocked(), heldByOtherReview,
        LocalDate.now(clock));
    reviewedLoans.saveAll(selected
        .stream()
        .map(loan -> ReviewedLoan
            .builder()
            .id(ReviewedLoan.idOf(review.getReviewNumber(), loan.getLoanAccountNumber()))
            .reviewNumber(review.getReviewNumber())
            .loanAccountNumber(loan.getLoanAccountNumber())
            .customerNumber(loan.getCustomerNumber())
            .customerName(loan.getCustomerName())
            .oldScore(loan.getLastKnownScore())
            .onWatchListBefore(loan.isOnWatchList())
            .build())
        .toList());
    review.setLoansSelected(selected.size());
    review.setSelectedLoans(selected
        .stream()
        .map(loan -> loan.getLoanAccountNumber())
        .toList());
    if (selected.isEmpty()) {
      review.setStatus(ReviewStatus.NOTHING_TO_REVIEW);
      review.setFinishedAt(OffsetDateTime.now(clock));
    }
    workflow.caseChanged(review);

    log.info("Portfolio review '{}' ({}) takes {} loans", review.getReviewNumber(), review.getKind(), selected.size());

  }

  /**
   * "Request credit check": the review asks for a fresh credit check of the customer of one loan, a
   * case of its own in loan-approval, and from now on the run for this loan waits for the score. A
   * task which is delivered twice asks once.
   *
   * @param review            The review.
   * @param loanAccountNumber The loan of this run of the section.
   */
  public void requestCreditCheck(
      final Aggregate review,
      final String loanAccountNumber) {

    final var loan = reviewedLoans
        .lockedById(ReviewedLoan.idOf(review.getReviewNumber(), loanAccountNumber))
        .orElseThrow();
    if (loan.getCreditCheckAskedAt() != null) {
      log.info("Portfolio review '{}' asked for the credit check of loan '{}' before", review.getReviewNumber(),
          loanAccountNumber);
      return;
    }

    creditChecks.request(new CreditCheckAsked(
        CreditCheckAsked.PORTFOLIO_REVIEW,
        review.getReviewNumber(),
        loanAccountNumber,
        loan.getCustomerNumber()));
    loan.setCreditCheckAskedAt(OffsetDateTime.now(clock));

  }

  /**
   * The credit check of a loan reports its score. The score is taken once: an answer which comes
   * again changes nothing, and so does an answer for a review which does not wait for it. The loan
   * is at risk when the new score is below 500 or fell by 100 points or more. The review and the
   * row of the loan are locked, so answers which come at the same moment are taken one after the
   * other.
   *
   * @param answer The score and the loan it is for.
   */
  @Override
  public void finished(
      final CreditCheckAnswer answer) {

    final var review = reviews
        .lockedById(answer.caseNumber())
        .orElse(null);
    final var loan = reviewedLoans
        .lockedById(ReviewedLoan.idOf(answer.caseNumber(), answer.loanAccountNumber()))
        .orElse(null);
    if ((review == null) || (loan == null) || (review.getStatus() != ReviewStatus.RUNNING) || (loan.getNewScore() != null)) {
      log.info("Portfolio review '{}' does not wait for the score of loan '{}', so it does not use it",
          answer.caseNumber(), answer.loanAccountNumber());
      return;
    }

    loan.setNewScore(answer.score());
    loan.setAtRisk(LoanRiskRules.isAtRisk(loan.getOldScore(), answer.score()));
    if (loan.isAtRisk()) {
      review.getLoansAtRisk().add(loan.getLoanAccountNumber());
      // The column "loans at risk" of the case list changed.
      workflow.caseChanged(review);
    }
    workflow.creditCheckFinished(review, loan.getLoanAccountNumber());

    log.info("Portfolio review '{}' got the score {} for loan '{}' (last known {}), at risk: {}", review.getReviewNumber(),
        answer.score(), loan.getLoanAccountNumber(), loan.getOldScore(), loan.isAtRisk());

  }

  /**
   * "Record review result": the register gets the date of the review, the new score and the watch
   * list flag the decision leaves. A loan which needed no decision keeps its flag. A task which is
   * delivered twice records once.
   *
   * @param review            The review.
   * @param loanAccountNumber The loan of this run of the section.
   */
  public void recordReviewResult(
      final Aggregate review,
      final String loanAccountNumber) {

    final var loan = reviewedLoans
        .lockedById(ReviewedLoan.idOf(review.getReviewNumber(), loanAccountNumber))
        .orElseThrow();
    if (loan.getReviewedAt() != null) {
      log.info("The result of the review of loan '{}' was recorded before", loanAccountNumber);
      return;
    }

    final var entry = register.findById(loanAccountNumber).orElseThrow();
    final var decision = loan.getDecision();
    final var onWatchList = (decision == null) || (decision == LoanDecision.NO_ACTION)
        ? entry.isOnWatchList()
        : (decision == LoanDecision.PUT_ON_WATCH_LIST);
    final var reviewedAt = OffsetDateTime.now(clock);
    entry.setLastReviewDate(reviewedAt.toLocalDate());
    entry.setLastKnownScore(loan.getNewScore());
    entry.setOnWatchList(onWatchList);
    register.save(entry);
    loan.setOnWatchListAfter(onWatchList);
    loan.setReviewedAt(reviewedAt);

    log.info("Loan '{}' was reviewed: score {} (before {}), on the watch list: {}", loanAccountNumber, loan.getNewScore(),
        loan.getOldScore(), onWatchList);

  }

  /**
   * "Send review report": the risk managers get one mail with the counts of the review and the
   * loans at risk, and the review is finished. The reference of the mail is the review number, so a
   * task which is delivered twice sends one mail.
   *
   * @param review The review whose loans are all reviewed.
   */
  public void sendReviewReport(
      final Aggregate review) {

    final var loans = reviewedLoans.findByReviewNumber(review.getReviewNumber());
    final var atRisk = loans
        .stream()
        .filter(ReviewedLoan::isAtRisk)
        .sorted(Comparator.comparing(ReviewedLoan::getLoanAccountNumber))
        .map(loan -> Map.<String, Object>of(
            "loanAccountNumber", loan.getLoanAccountNumber(),
            "customer", loan.getCustomerName(),
            "oldScore", loan.getOldScore(),
            "newScore", loan.getNewScore()))
        .toList();
    final var data = Map.<String, Object>of(
        "reviewNumber", review.getReviewNumber(),
        "reviewedLoans", loans.size(),
        "loansAtRisk", atRisk.size(),
        "putOnWatchList", (int) loans
            .stream()
            .filter(loan -> !loan.isOnWatchListBefore() && loan.isOnWatchListAfter())
            .count(),
        "takenOffWatchList", (int) loans
            .stream()
            .filter(loan -> loan.isOnWatchListBefore() && !loan.isOnWatchListAfter())
            .count(),
        "atRisk", atRisk);
    correspondence.send(new Letter(
        review.getReviewNumber() + "-PORTFOLIO_REVIEW_REPORT",
        Template.PORTFOLIO_REVIEW_REPORT,
        Recipient.internalMailbox(RISK_MANAGERS_MAILBOX),
        "en",
        data,
        List.of()));

    review.setStatus(ReviewStatus.FINISHED);
    if (review.getFinishedAt() == null) {
      review.setFinishedAt(OffsetDateTime.now(clock));
    }
    workflow.caseChanged(review);

    log.info("Portfolio review '{}' is finished: {} loans, {} at risk", review.getReviewNumber(), loans.size(),
        atRisk.size());

  }

  private ReviewCounter lockedCounterOf(
      final int year) {

    return counters
        .lockedFor(year)
        .orElseGet(() -> new ReviewCounter(year, 0));

  }

  /**
   * The next number of a review, for example {@code PR-2026-000007}. The counter of the year is
   * locked until the end of the transaction, so two reviews never get the same number.
   */
  private String nextNumber(
      final ReviewCounter counter) {

    counter.setTaken(counter.getTaken() + 1);
    counters.saveAndFlush(counter);
    return String.format("PR-%d-%06d", counter.getReviewYear(), counter.getTaken());

  }

}
