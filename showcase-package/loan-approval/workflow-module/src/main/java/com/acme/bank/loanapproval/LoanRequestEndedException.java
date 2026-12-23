package com.acme.bank.loanapproval;

/**
 * An action on a loan request which is not possible any more because the case ended meanwhile.
 * The page tells the user why and loads the case again.
 */
public class LoanRequestEndedException extends RuntimeException {

  private static final long serialVersionUID = 1L;

  public LoanRequestEndedException(
      final String loanRequestNumber) {

    super("The loan request '" + loanRequestNumber + "' has ended");

  }

}
