package com.acme.bank.loanapproval.creditcheck;

/**
 * Where a credit check stands, in the words people see in the case list and on the case page.
 * The statuses come with the steps of the process which set them.
 */
public enum CreditCheckStatus {

  /** The agency was asked and has not answered. */
  WAITING_FOR_AGENCY("Waiting for agency", "Wartet auf Auskunftei"),

  /** The agency did not answer in time, and a risk analyst rates the customer. */
  MANUAL_RATING("Manual rating", "Manuelle Bewertung"),

  /** The score is reported to the case which asked. */
  FINISHED("Finished", "Abgeschlossen");

  private final String english;

  private final String german;

  CreditCheckStatus(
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

}
