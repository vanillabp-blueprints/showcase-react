package com.acme.bank.loanapproval.overdraft;

/**
 * Where an overdraft request stands, in the words people see in the case list. The statuses come
 * with the steps of the process which set them.
 */
public enum OverdraftStatus {

  /** The credit check is asked for and has not reported its score. */
  CREDIT_CHECK("Credit check", "Bonitätsprüfung"),

  /** The limit is set on the current account and the customer is told. The case ended. */
  LIMIT_SET("Limit set", "Limit gesetzt"),

  /** The bank grants no limit and the customer is told. The case ended. */
  REJECTED("Rejected", "Abgelehnt");

  private final String english;

  private final String german;

  OverdraftStatus(
      final String english,
      final String german) {

    this.english = english;
    this.german = german;

  }

  /**
   * The status in English, the default language.
   *
   * @return The text.
   */
  public String english() {

    return english;

  }

  /**
   * The status in German.
   *
   * @return The text.
   */
  public String german() {

    return german;

  }

  /**
   * Whether the case has ended with this status.
   *
   * @return True for the two end statuses.
   */
  public boolean isEnd() {

    return this != CREDIT_CHECK;

  }

}
