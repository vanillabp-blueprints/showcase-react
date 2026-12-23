package com.acme.bank.externalsystems.esignature;

/**
 * An event names an envelope the bank does not know. The service is told, so it does not try
 * again.
 */
public class UnknownEnvelopeException extends Exception {

  private static final long serialVersionUID = 1L;

  public UnknownEnvelopeException(
      final SignatureEvent event) {

    super("No contract waits for the envelope '"
        + event.envelopeId()
        + "' with the document reference '"
        + event.documentReference()
        + "'");

  }

}
