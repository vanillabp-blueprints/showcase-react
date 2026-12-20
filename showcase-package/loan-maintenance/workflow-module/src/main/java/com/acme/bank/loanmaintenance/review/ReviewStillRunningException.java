package com.acme.bank.loanmaintenance.review;

/**
 * A risk manager asks for a review while a requested one still runs. The dialog says "A requested
 * portfolio review is still running." and starts nothing.
 */
public class ReviewStillRunningException extends RuntimeException {

  private static final long serialVersionUID = 1L;

  public ReviewStillRunningException() {

    super("A requested portfolio review is still running");

  }

}
