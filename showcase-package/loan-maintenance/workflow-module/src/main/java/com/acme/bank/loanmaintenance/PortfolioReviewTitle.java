package com.acme.bank.loanmaintenance;

import java.util.Locale;
import java.util.Map;

import com.acme.bank.loanmaintenance.model.Aggregate;
import com.acme.bank.loanmaintenance.model.ReviewedLoan;

/**
 * The words the cockpit shows about a portfolio review, in English and in German. The cockpit
 * picks the language of the user. The case is "Portfolioprüfung" in every German text.
 */
final class PortfolioReviewTitle {

  private PortfolioReviewTitle() {
  }

  /**
   * The title of the case, for example "Portfolio review PR-2026-000007, scheduled".
   *
   * @param review The review.
   * @return The title per language code.
   */
  static Map<String, String> of(
      final Aggregate review) {

    return Map.of(
        "en", "Portfolio review " + review.getReviewNumber() + ", " + review.getKind().english().toLowerCase(Locale.ENGLISH),
        "de", "Portfolioprüfung " + review.getReviewNumber() + ", " + review.getKind().german().toLowerCase(Locale.GERMAN));

  }

  /**
   * The title of the task "Assess loan at risk", for example "Score of Jane Roe fell from 820 to 480".
   * It says what happened and to whom, so nobody has to open the task to see it.
   *
   * @param loan The loan of the review whose score the credit check found.
   * @return The title per language code.
   */
  static Map<String, String> assessLoanAtRisk(
      final ReviewedLoan loan) {

    return Map.of(
        "en", "Score of " + loan.getCustomerName() + " fell from " + loan.getOldScore() + " to " + loan.getNewScore(),
        "de", "Score von " + loan.getCustomerName() + " von " + loan.getOldScore() + " auf " + loan.getNewScore()
            + " gefallen");

  }

}
