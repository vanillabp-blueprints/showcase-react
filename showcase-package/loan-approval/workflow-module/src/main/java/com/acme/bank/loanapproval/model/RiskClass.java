package com.acme.bank.loanapproval.model;

/**
 * How risky a loan is, decided by the decision table "Determine risk class" from the credit
 * score and the amount. The class decides which way the loan request goes on, and it decides the
 * interest rate.
 */
public enum RiskClass {

  /** No risk assessment, no approval. */
  LOW("Low", "Niedrig"),

  /** Risk assessment and approval. */
  MEDIUM("Medium", "Mittel"),

  /** Risk assessment with collateral, and approval. */
  HIGH("High", "Hoch"),

  /** The loan is rejected. */
  REJECT("Reject", "Ablehnung");

  private final String english;

  private final String german;

  RiskClass(
      final String english,
      final String german) {

    this.english = english;
    this.german = german;

  }

  /**
   * The risk class in English, the default language.
   *
   * @return The text.
   */
  public String english() {

    return english;

  }

  /**
   * The risk class in German.
   *
   * @return The text.
   */
  public String german() {

    return german;

  }

}
