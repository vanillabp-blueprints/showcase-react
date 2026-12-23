package com.acme.bank.loanmaintenance.review;

import java.util.ArrayList;
import java.util.List;

import com.acme.bank.loanmaintenance.model.LoanDecision;
import com.acme.bank.loanmaintenance.review.ReviewRefusedException.Problem;

/**
 * When a loan is at risk (requirement 9.3) and what the risk analyst may enter about it
 * (requirement 11.3). The rules are plain functions, so a test needs no process.
 */
public final class LoanRiskRules {

  /** The field of the form which holds the decision. */
  public static final String DECISION = "decision";

  /** The field of the form which holds the comment. */
  public static final String COMMENT = "comment";

  /** A new score below this makes a loan a loan at risk. */
  static final int SCORE_BELOW_WHICH_AT_RISK = 500;

  /** A new score this many points or more below the last known score makes a loan a loan at risk. */
  static final int DROP_FROM_WHICH_AT_RISK = 100;

  /** The longest comment, in characters. */
  public static final int COMMENT_MAXIMUM = 1000;

  private LoanRiskRules() {
  }

  /**
   * Whether a loan is at risk.
   *
   * @param lastKnownScore The score the register knew before the credit check.
   * @param newScore       The score of the fresh credit check.
   * @return True if the new score is below 500, or 100 points or more below the last known score.
   */
  public static boolean isAtRisk(
      final int lastKnownScore,
      final int newScore) {

    return (newScore < SCORE_BELOW_WHICH_AT_RISK) || ((lastKnownScore - newScore) >= DROP_FROM_WHICH_AT_RISK);

  }

  /**
   * Finds what is wrong with the entries of the form. The decision is required, the comment is
   * required unless the decision is No action, and a loan is taken off the watch list only if it is
   * on it.
   *
   * @param decision    What the risk analyst decided.
   * @param comment     What the risk analyst wrote.
   * @param onWatchList Whether the loan is on the watch list now.
   * @return The wrong fields. Empty if the task can be completed.
   */
  public static List<Problem> problemsOf(
      final LoanDecision decision,
      final String comment,
      final boolean onWatchList) {

    final var problems = new ArrayList<Problem>();
    if (decision == null) {
      problems.add(new Problem(DECISION, "MISSING"));
    } else if ((decision == LoanDecision.TAKE_OFF_WATCH_LIST) && !onWatchList) {
      problems.add(new Problem(DECISION, "NOT_ON_WATCH_LIST"));
    }
    final var isBlank = (comment == null) || comment.isBlank();
    if ((decision != null) && (decision != LoanDecision.NO_ACTION) && isBlank) {
      problems.add(new Problem(COMMENT, "MISSING"));
    } else if (!isBlank && (comment.strip().length() > COMMENT_MAXIMUM)) {
      problems.add(new Problem(COMMENT, "TOO_LONG"));
    }
    return problems;

  }

}
