package com.acme.bank.externalsystems.partneroffer;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * What a partner bank answers to a request: an offer or a refusal.
 *
 * @param partnerReference     The reference the partner bank gave the request.
 * @param requestReference     The bank's reference of the request.
 * @param outcome              Whether the partner bank offers or refuses.
 * @param fundingMarginPercent For an offer: what the partner bank asks for its share, in percent per
 *                             year. Lower is better for the bank.
 * @param shareAmount          For an offer: the share the partner bank is willing to take.
 * @param validUntil           For an offer: the last day the offer holds.
 * @param refusalReason        For a refusal: why, if the partner bank said.
 */
public record PartnerAnswer(
    String partnerReference,
    String requestReference,
    Outcome outcome,
    BigDecimal fundingMarginPercent,
    BigDecimal shareAmount,
    LocalDate validUntil,
    String refusalReason) {

  /** What the partner bank does with the request. */
  public enum Outcome {

    /** The partner bank offers to take a share. */
    OFFER,

    /** The partner bank does not take a share. */
    REFUSAL

  }

}
