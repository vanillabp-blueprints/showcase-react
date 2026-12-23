package com.acme.bank.loanmaintenance;

import java.time.OffsetDateTime;
import java.util.List;

import com.acme.bank.loanmaintenance.model.LoanDecision;
import com.acme.bank.loanmaintenance.model.ReviewKind;
import com.acme.bank.loanmaintenance.model.ReviewStatus;

/**
 * What the case page shows about a portfolio review.
 *
 * @param reviewNumber The number of the review.
 * @param kind         How the review started.
 * @param status       Where the review stands.
 * @param requestedBy  The user who started a requested review, or {@code system}.
 * @param reason       Why a risk manager asked for the review, empty for a scheduled one.
 * @param startedAt    When the review started.
 * @param finishedAt   When the review ended, empty while it runs.
 * @param loans        One row per loan the review took.
 */
public record PortfolioReviewView(
    String reviewNumber,
    ReviewKind kind,
    ReviewStatus status,
    String requestedBy,
    String reason,
    OffsetDateTime startedAt,
    OffsetDateTime finishedAt,
    List<Loan> loans) {

  /**
   * The row of one loan.
   *
   * @param loanAccountNumber The loan account.
   * @param customerName      The customer.
   * @param oldScore          The last known score when the review took the loan.
   * @param newScore          The score of the new credit check, empty until it answered.
   * @param atRisk            Whether the new score makes the loan a loan at risk.
   * @param decision          What the analyst decided, empty for a loan which is not at risk or not yet decided.
   * @param decidedBy         The analyst who decided.
   */
  public record Loan(
      String loanAccountNumber,
      String customerName,
      int oldScore,
      Integer newScore,
      boolean atRisk,
      LoanDecision decision,
      String decidedBy) {
  }

}
