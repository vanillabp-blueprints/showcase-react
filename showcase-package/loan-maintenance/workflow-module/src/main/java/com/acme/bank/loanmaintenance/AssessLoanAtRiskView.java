package com.acme.bank.loanmaintenance;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import com.acme.bank.loanmaintenance.model.LoanDecision;
import com.acme.bank.loanmaintenance.model.ReviewedLoan;

/**
 * What the form of the user task "Assess loan at risk" shows: the loan and its scores, the
 * earlier reviews of the loan and the draft somebody saved.
 *
 * @param reviewNumber      The number of the portfolio review.
 * @param loanAccountNumber The loan account.
 * @param customerNumber    The number of the customer.
 * @param customerName      The full name of the customer.
 * @param amount            The amount of the loan in EUR.
 * @param payoutDate        The day the loan was paid out.
 * @param oldScore          The last known score before this review.
 * @param newScore          The score of the credit check of this review.
 * @param onWatchList       Whether the loan is on the watch list now.
 * @param history           The earlier reviews of the loan, the oldest first.
 * @param decision          The decision of the draft, or nothing.
 * @param comment           The comment of the draft, or nothing.
 * @param readOnly True if the task is done or the user only reads it: the form shows everything and no buttons.
 */
public record AssessLoanAtRiskView(
    String reviewNumber,
    String loanAccountNumber,
    String customerNumber,
    String customerName,
    BigDecimal amount,
    LocalDate payoutDate,
    int oldScore,
    int newScore,
    boolean onWatchList,
    List<EarlierReview> history,
    LoanDecision decision,
    String comment,
    boolean readOnly) {

  /**
   * One earlier review of the loan.
   *
   * @param reviewNumber The number of that review.
   * @param reviewedAt   When it was done with the loan.
   * @param oldScore     The last known score before it.
   * @param newScore     The score it found.
   * @param decision     What the analyst decided, or nothing if the loan needed no decision.
   * @param decidedBy    The analyst, or nothing.
   */
  public record EarlierReview(
      String reviewNumber,
      OffsetDateTime reviewedAt,
      int oldScore,
      int newScore,
      LoanDecision decision,
      String decidedBy) {

    static EarlierReview of(
        final ReviewedLoan loan) {

      return new EarlierReview(loan.getReviewNumber(), loan.getReviewedAt(), loan.getOldScore(), loan.getNewScore(),
          loan.getDecision(), loan.getDecidedBy());

    }

  }

}
