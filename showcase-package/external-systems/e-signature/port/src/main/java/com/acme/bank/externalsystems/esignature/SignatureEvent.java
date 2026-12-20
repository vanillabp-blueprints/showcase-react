package com.acme.bank.externalsystems.esignature;

import java.time.OffsetDateTime;

/**
 * What the signer did with a contract.
 *
 * @param envelopeId        The id the service gave the envelope.
 * @param documentReference The bank's reference of the contract.
 * @param outcome           Whether the signer signed or declined.
 * @param occurredAt        When it happened, as the service says.
 * @param declineReason     Why the signer declined, if the signer said.
 */
public record SignatureEvent(
    String envelopeId,
    String documentReference,
    Outcome outcome,
    OffsetDateTime occurredAt,
    String declineReason) {

  /** What the signer did. */
  public enum Outcome {

    /** The signer signed the contract. */
    SIGNED,

    /** The signer refused to sign. */
    DECLINED

  }

}
