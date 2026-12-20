package com.acme.bank.loanmaintenance.review;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Set;

import com.acme.bank.loanmaintenance.model.ReviewKind;
import com.acme.bank.loanmaintenance.register.LoanRegisterEntry;

/**
 * Which loans of the register a portfolio review takes (requirement 9.3). The rules are plain
 * functions of the register, the kind of the review and the day, so a test needs no process.
 */
public final class LoanSelectionRules {

  /** A scheduled review takes a loan whose last review, or payout, is this many months ago or more. */
  static final int MONTHS_BETWEEN_REVIEWS = 12;

  /** A scheduled review takes a loan on the watch list whose last review is this many months ago or more. */
  static final int MONTHS_BETWEEN_REVIEWS_ON_THE_WATCH_LIST = 1;

  private LoanSelectionRules() {
  }

  /**
   * The loans a review takes.
   *
   * <p>
   * A requested review takes every loan. A scheduled review takes the loans which are due: 12
   * months since the last review (or the payout, if the loan was never reviewed), and for a loan on
   * the watch list one month since the last review. A loan which another running review holds is
   * skipped, whatever the kind.
   * </p>
   *
   * <p>
   * A loan of a scheduled review without a date to count from is not taken. A review costs a credit
   * check, and a value which is missing takes the path which commits the bank to nothing.
   * </p>
   *
   * @param kind              How the review started.
   * @param register          Every loan of the register.
   * @param heldByOtherReview The loan accounts which another running review holds.
   * @param today             The day of the review.
   * @return The loans to review, in the order of the register.
   */
  public static List<LoanRegisterEntry> select(
      final ReviewKind kind,
      final Collection<LoanRegisterEntry> register,
      final Set<String> heldByOtherReview,
      final LocalDate today) {

    return register
        .stream()
        .filter(loan -> !heldByOtherReview.contains(loan.getLoanAccountNumber()))
        .filter(loan -> (kind == ReviewKind.REQUESTED) || isDue(loan, today))
        .toList();

  }

  private static boolean isDue(
      final LoanRegisterEntry loan,
      final LocalDate today) {

    final var lastReviewOrPayout = (loan.getLastReviewDate() != null)
        ? loan.getLastReviewDate()
        : loan.getPayoutDate();
    if (lastReviewOrPayout == null) {
      return false;
    }

    if (!lastReviewOrPayout.isAfter(today.minusMonths(MONTHS_BETWEEN_REVIEWS))) {
      return true;
    }
    return loan.isOnWatchList()
        && !lastReviewOrPayout.isAfter(today.minusMonths(MONTHS_BETWEEN_REVIEWS_ON_THE_WATCH_LIST));

  }

}
