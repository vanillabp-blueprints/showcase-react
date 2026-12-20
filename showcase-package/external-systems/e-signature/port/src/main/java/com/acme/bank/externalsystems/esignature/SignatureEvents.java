package com.acme.bank.externalsystems.esignature;

/**
 * What the bank does when the e-signature service reports. The workflow module implements it, the
 * adapter calls it. So the module never sees how the event arrived.
 */
public interface SignatureEvents {

  /**
   * Takes an event. An event which comes twice changes nothing the second time.
   *
   * @param event What the signer did.
   * @throws UnknownEnvelopeException If no contract waits for the envelope.
   */
  void take(
      SignatureEvent event) throws UnknownEnvelopeException;

}
