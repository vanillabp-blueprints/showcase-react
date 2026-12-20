package com.acme.bank.loanapproval.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

import org.hibernate.envers.Audited;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.ToString;

/**
 * What one partner bank did with the request for a share of a very large loan: the request
 * and, once it came, the answer. Every partner bank is a row of its own, because the section "Get
 * partner offer" runs once per partner bank at the same time, and each run writes only its own row,
 * never an attribute the others write.
 *
 * <p>
 * The row stays after the section is done. A case page which shows the answers of the partner banks
 * reads it from here.
 * </p>
 */
@Audited
@Entity(name = "LoanApprovalPartnerBankAnswer")
@Table(name = "LOAN_APPROVAL_PARTNER_ANSWER")
@Getter
@ToString
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class PartnerBankAnswer {

  /** The bank's reference of the request, which the answer names again. One per loan request and partner bank. */
  @Id
  private String requestReference;

  /** The partner bank which was asked, for example {@code PB-NORTH}. */
  @Column(nullable = false)
  private String partnerBankId;

  /** The reference the partner bank gave the request. */
  private String partnerReference;

  /** When the bank asked. */
  private OffsetDateTime askedAt;

  @Enumerated(EnumType.STRING)
  private PartnerAnswerStatus status;

  /** When the bank reminded the partner bank. Empty until then: a partner bank is reminded once. */
  private OffsetDateTime remindedAt;

  /** When the answer arrived, or when the bank gave up waiting for it. Empty until then. */
  private OffsetDateTime answeredAt;

  /** For an offer: what the partner bank asks for its share, in percent per year. */
  private BigDecimal fundingMarginPercent;

  /** For an offer: the share the partner bank offers. */
  private BigDecimal shareAmount;

  /** For an offer: the last day it holds. */
  private LocalDate validUntil;

  /**
   * For an offer: whether it counts. The share is exactly half of the amount and it holds for 30 days
   * after it arrived. Decided when the offer arrived, with the day it arrived. Empty for everything
   * else.
   */
  private Boolean offerValid;

  /** For a refusal: why, if the partner bank said. */
  @Column(length = 1000)
  private String refusalReason;

  /**
   * A request the bank just sent.
   *
   * @param requestReference The bank's reference of the request.
   * @param partnerBankId    The partner bank which is asked.
   * @param partnerReference The reference the partner bank gave the request.
   * @param askedAt          When the bank asked.
   * @return The new row, waiting for the answer.
   */
  public static PartnerBankAnswer asked(
      final String requestReference,
      final String partnerBankId,
      final String partnerReference,
      final OffsetDateTime askedAt) {

    final var answer = new PartnerBankAnswer();
    answer.requestReference = requestReference;
    answer.partnerBankId = partnerBankId;
    answer.partnerReference = partnerReference;
    answer.askedAt = askedAt;
    answer.status = PartnerAnswerStatus.ASKED;
    return answer;

  }

  /**
   * Whether the partner bank has not answered yet.
   *
   * @return True while the request is waiting for its answer.
   */
  public boolean isWaiting() {

    return status == PartnerAnswerStatus.ASKED;

  }

  /**
   * Whether this row holds an offer which counts.
   *
   * @return True for an offer with the right share which holds long enough.
   */
  public boolean isValidOffer() {

    return (status == PartnerAnswerStatus.OFFERED) && Boolean.TRUE.equals(offerValid);

  }

  /**
   * Whether the bank reminded the partner bank before.
   *
   * @return True after the reminder.
   */
  public boolean isReminded() {

    return remindedAt != null;

  }

  /**
   * Keeps that the partner bank was reminded.
   *
   * @param at When the reminder was sent.
   */
  public void takeReminder(
      final OffsetDateTime at) {

    remindedAt = at;

  }

  /**
   * Keeps that the partner bank did not answer in time. Its answer does not count from now on.
   *
   * @param at When the bank gave up waiting.
   */
  public void takeMissingAnswer(
      final OffsetDateTime at) {

    status = PartnerAnswerStatus.MISSING;
    answeredAt = at;

  }

  /**
   * Whether the bank gave up waiting for the answer of the partner bank.
   *
   * @return True once the deadline is over and no answer came.
   */
  public boolean isMissing() {

    return status == PartnerAnswerStatus.MISSING;

  }

  /**
   * Keeps an offer.
   *
   * @param margin     What the partner bank asks for its share, in percent per year.
   * @param share      The share the partner bank offers.
   * @param until      The last day the offer holds.
   * @param valid      Whether the offer counts, see {@link PartnerOfferRules}.
   * @param receivedAt When the offer arrived.
   */
  public void takeOffer(
      final BigDecimal margin,
      final BigDecimal share,
      final LocalDate until,
      final boolean valid,
      final OffsetDateTime receivedAt) {

    status = PartnerAnswerStatus.OFFERED;
    fundingMarginPercent = margin;
    shareAmount = share;
    validUntil = until;
    offerValid = valid;
    answeredAt = receivedAt;

  }

  /**
   * Keeps a refusal.
   *
   * @param reason     Why the partner bank refused, if it said.
   * @param receivedAt When the refusal arrived.
   */
  public void takeRefusal(
      final String reason,
      final OffsetDateTime receivedAt) {

    status = PartnerAnswerStatus.REFUSED;
    refusalReason = reason;
    answeredAt = receivedAt;

  }

}
