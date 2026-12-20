package com.acme.bank.loanapproval;

/**
 * A user who assessed the risk of a loan, or who requested it, tried to decide about it.
 */
public class FourEyesViolationException extends RuntimeException {

  private static final long serialVersionUID = 1L;

  /**
   * @param loanRequestNumber The loan request.
   * @param user              The user who must not decide.
   */
  public FourEyesViolationException(
      final String loanRequestNumber,
      final String user) {

    super("'" + user + "' assessed the risk of loan request '" + loanRequestNumber + "' or requested it, so '"
        + user + "' must not decide about it.");

  }

}
