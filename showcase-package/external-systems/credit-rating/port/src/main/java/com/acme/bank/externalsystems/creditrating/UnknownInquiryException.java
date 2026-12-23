package com.acme.bank.externalsystems.creditrating;

/**
 * An answer names neither reference of an inquiry the bank knows. The agency is told, so it
 * does not try again.
 */
public class UnknownInquiryException extends Exception {

  private static final long serialVersionUID = 1L;

  public UnknownInquiryException(
      final CreditAnswer answer) {

    super("No credit check with the reference '"
        + answer.reference()
        + "' or the agency reference '"
        + answer.agencyReference()
        + "' is waiting");

  }

}
