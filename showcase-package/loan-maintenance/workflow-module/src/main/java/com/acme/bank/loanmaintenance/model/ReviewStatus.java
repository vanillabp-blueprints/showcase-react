package com.acme.bank.loanmaintenance.model;

/** The statuses of a portfolio review (requirement 9.3). */
public enum ReviewStatus {

  RUNNING("Running", "Läuft"),

  FINISHED("Finished", "Abgeschlossen"),

  NOTHING_TO_REVIEW("Nothing to review", "Nichts zu prüfen");

  private final String english;

  private final String german;

  ReviewStatus(
      final String english,
      final String german) {

    this.english = english;
    this.german = german;

  }

  public String english() {

    return english;

  }

  public String german() {

    return german;

  }

}
