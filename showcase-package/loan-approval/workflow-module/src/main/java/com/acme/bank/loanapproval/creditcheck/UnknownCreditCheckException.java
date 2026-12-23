package com.acme.bank.loanapproval.creditcheck;

/** The number names no credit check of this module. */
public class UnknownCreditCheckException extends RuntimeException {

  private static final long serialVersionUID = 1L;

  public UnknownCreditCheckException(
      final String creditCheckNumber) {

    super("There is no credit check '" + creditCheckNumber + "'");

  }

}
