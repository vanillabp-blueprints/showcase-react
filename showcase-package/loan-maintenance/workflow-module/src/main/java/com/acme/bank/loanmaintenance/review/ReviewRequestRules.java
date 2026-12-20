package com.acme.bank.loanmaintenance.review;

import java.util.List;

import com.acme.bank.loanmaintenance.review.ReviewRefusedException.Problem;

/** What the bank accepts when a risk manager starts a portfolio review (requirement 9.2). */
public final class ReviewRequestRules {

  /** The field of the dialog which holds the reason. */
  public static final String REASON = "reason";

  /** The name of the problem which is no field of the dialog: a requested review runs. */
  public static final String REVIEW = "review";

  /** The longest reason, in characters. */
  public static final int REASON_MAXIMUM = 200;

  private ReviewRequestRules() {
  }

  /**
   * Finds what is wrong with the reason. A reason of blanks is no reason.
   *
   * @param reason What the risk manager typed.
   * @return The wrong fields. Empty if the review can start.
   */
  public static List<Problem> problemsOf(
      final String reason) {

    if ((reason == null) || reason.isBlank()) {
      return List.of(new Problem(REASON, "MISSING"));
    }
    if (reason.strip().length() > REASON_MAXIMUM) {
      return List.of(new Problem(REASON, "TOO_LONG"));
    }
    return List.of();

  }

}
