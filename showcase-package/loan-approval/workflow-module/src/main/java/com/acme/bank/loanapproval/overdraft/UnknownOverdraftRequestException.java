package com.acme.bank.loanapproval.overdraft;

/** The number names no overdraft request of this module. */
public class UnknownOverdraftRequestException extends RuntimeException {

  private static final long serialVersionUID = 1L;

  public UnknownOverdraftRequestException(
      final String overdraftRequestNumber) {

    super("There is no overdraft request '" + overdraftRequestNumber + "'");

  }

}
