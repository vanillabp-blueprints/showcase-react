package com.acme.bank.externalsystems.partneroffer;

/**
 * An answer came after the deadline. The bank has given up waiting for it, the answer is not taken
 * and the partner bank is told, so it does not try again.
 */
public class AnswerTooLateException extends Exception {

  private static final long serialVersionUID = 1L;

  public AnswerTooLateException(
      final PartnerAnswer answer) {

    super("The deadline for the offer request '"
        + answer.requestReference()
        + "' is over, so the answer of the partner reference '"
        + answer.partnerReference()
        + "' is not taken");

  }

}
