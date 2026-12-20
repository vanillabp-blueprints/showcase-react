package com.acme.bank.externalsystems.esignature;

/**
 * The e-signature, as the workflow modules see it: the contract the customer signs, which the
 * e-signature service reports later.
 *
 * <p>
 * The interface is named after the role the system plays, not after the product which plays
 * it. A workflow module knows this interface and nothing else. Which system answers, and how the
 * application talks to it, is decided by the adapter on the classpath. The answer does not come
 * back from a call here. It comes later, and the module takes it through {@link SignatureEvents}.
 * </p>
 */
public interface ContractSigning {

  /**
   * Sends a contract to the signer. A second call with the same document reference is not a new
   * envelope: the service gives the id of the first one.
   *
   * @param contract The contract and who signs it.
   * @return The id the e-signature service gave the envelope.
   */
  String send(
      ContractToSign contract);

  /**
   * Voids an envelope which is still open, so the signer can no longer sign. Voiding an envelope
   * which is voided already does nothing.
   *
   * @param envelopeId The id the service gave the envelope.
   * @return True if the envelope is voided now. False if the signer signed or declined already
   *         and the envelope can no longer be voided.
   */
  boolean voidEnvelope(
      String envelopeId);

}
