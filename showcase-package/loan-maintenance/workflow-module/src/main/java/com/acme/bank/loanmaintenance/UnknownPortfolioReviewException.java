package com.acme.bank.loanmaintenance;

/** The number names no portfolio review of this module. */
public class UnknownPortfolioReviewException extends RuntimeException {

  private static final long serialVersionUID = 1L;

  public UnknownPortfolioReviewException(
      final String reviewNumber) {

    super("There is no portfolio review '" + reviewNumber + "'");

  }

}
