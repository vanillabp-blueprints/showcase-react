package com.acme.bank.loanapproval;

/**
 * Documents were registered for a loan request which does not wait for them (any more): the
 * documents are checked already, or the case ended. The page tells the user why and loads the
 * case again.
 */
public class LoanRequestNotWaitingForDocumentsException extends RuntimeException {

  private static final long serialVersionUID = 1L;

  public LoanRequestNotWaitingForDocumentsException(
      final String loanRequestNumber) {

    super("The loan request '" + loanRequestNumber + "' does not wait for documents");

  }

}
