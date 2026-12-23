package com.acme.bank.loanmaintenance.model;

/**
 * How a portfolio review started (requirement 9.2): by the schedule, or because a risk manager
 * asked for it.
 */
public enum ReviewKind {

  SCHEDULED("Scheduled", "Geplant"),

  REQUESTED("Requested", "Angefordert");

  private final String english;

  private final String german;

  ReviewKind(
      final String english,
      final String german) {

    this.english = english;
    this.german = german;

  }

  /** The kind as the English texts of the cockpit name it, for example {@code Scheduled}. */
  public String english() {

    return english;

  }

  /** The kind as the German texts of the cockpit name it, for example {@code Geplant}. */
  public String german() {

    return german;

  }

}
