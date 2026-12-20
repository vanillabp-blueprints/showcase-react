package com.acme.bank.externalsystems.partneroffer;

/**
 * An answer names a request the bank does not know. The partner bank is told, so it does not try
 * again.
 */
public class UnknownOfferRequestException extends Exception {

  private static final long serialVersionUID = 1L;

  public UnknownOfferRequestException(
      final PartnerAnswer answer) {

    super("No offer request with the reference '"
        + answer.requestReference()
        + "' and the partner reference '"
        + answer.partnerReference()
        + "' waits for an answer");

  }

}
