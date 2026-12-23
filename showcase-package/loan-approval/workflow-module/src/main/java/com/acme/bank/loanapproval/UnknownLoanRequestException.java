package com.acme.bank.loanapproval;

/** The number names no loan request of this module. */
public class UnknownLoanRequestException extends RuntimeException {

  private static final long serialVersionUID = 1L;

  public UnknownLoanRequestException(
      final String loanRequestNumber) {

    super("There is no loan request '" + loanRequestNumber + "'");

  }

}
