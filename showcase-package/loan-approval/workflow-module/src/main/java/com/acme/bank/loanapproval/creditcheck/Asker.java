package com.acme.bank.loanapproval.creditcheck;

import com.acme.bank.externalsystems.creditrating.Inquiry.Purpose;

/**
 * Who asks for a credit check. The credit check does not know what the asking case is about. It
 * knows the kind of case, which tells the agency why the bank asks.
 */
public enum Asker {

  /** A loan request, which wants to know if the bank may lend. */
  LOAN_REQUEST(Purpose.NEW_CREDIT, "loan request", "Kreditantrag"),

  /** An overdraft request. */
  OVERDRAFT_REQUEST(Purpose.OVERDRAFT, "overdraft request", "Überziehungsrahmen"),

  /** A portfolio review, which watches a loan the bank has paid out. */
  PORTFOLIO_REVIEW(Purpose.PORTFOLIO_MONITORING, "portfolio review", "Portfolioprüfung");

  private final Purpose purpose;

  private final String english;

  private final String german;

  Asker(
      final Purpose purpose,
      final String english,
      final String german) {

    this.purpose = purpose;
    this.english = english;
    this.german = german;

  }

  /**
   * The reason the agency keeps with every inquiry.
   *
   * @return The purpose of the inquiry.
   */
  public Purpose purpose() {

    return purpose;

  }

  /**
   * The kind of case in English, the default language.
   *
   * @return The text.
   */
  public String english() {

    return english;

  }

  /**
   * The kind of case in German.
   *
   * @return The text.
   */
  public String german() {

    return german;

  }

}
