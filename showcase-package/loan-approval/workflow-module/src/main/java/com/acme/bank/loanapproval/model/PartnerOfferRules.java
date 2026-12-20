package com.acme.bank.loanapproval.model;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

/**
 * What the bank accepts of a partner bank's offer, and which of the offers it takes.
 *
 * <p>
 * An offer is valid only if its share is exactly half the amount of the loan and it holds for at
 * least 30 days after it arrived. Of the valid offers the bank takes the one with the lowest funding
 * margin, and the first one if two have the same.
 * </p>
 */
public final class PartnerOfferRules {

  /** How many days an offer has to hold after the day it arrived. */
  public static final int MINIMUM_DAYS_VALID = 30;

  private PartnerOfferRules() {
  }

  /**
   * The share a partner bank is asked to take: half of the loan.
   *
   * @param loanAmount The amount of the loan.
   * @return Half of it, to the cent.
   */
  public static BigDecimal shareOf(
      final BigDecimal loanAmount) {

    return loanAmount.divide(BigDecimal.valueOf(2), 2, RoundingMode.HALF_UP);

  }

  /**
   * Whether an offer counts. An offer without a share, a margin or a day it holds until never counts:
   * a value which is missing leads to the path which commits to nothing.
   *
   * @param loanAmount The amount of the loan.
   * @param share      The share the partner bank offers.
   * @param margin     What the partner bank asks for its share.
   * @param validUntil The last day the offer holds.
   * @param arrivedOn  The day the offer arrived.
   * @return True if the share is exactly half and the offer holds for 30 days after it arrived.
   */
  public static boolean isValid(
      final BigDecimal loanAmount,
      final BigDecimal share,
      final BigDecimal margin,
      final LocalDate validUntil,
      final LocalDate arrivedOn) {

    if ((loanAmount == null) || (share == null) || (margin == null) || (validUntil == null)) {
      return false;
    }
    return (share.compareTo(shareOf(loanAmount)) == 0)
        && !validUntil.isBefore(arrivedOn.plusDays(MINIMUM_DAYS_VALID));

  }

  /**
   * The offer the bank takes.
   *
   * @param answers The answers of the partner banks.
   * @param order   The partner banks in the order they were asked. It settles a tie.
   * @return The valid offer with the lowest margin, or nothing if no partner bank made a valid offer.
   */
  public static Optional<PartnerBankAnswer> best(
      final Collection<PartnerBankAnswer> answers,
      final List<String> order) {

    return answers
        .stream()
        .filter(PartnerBankAnswer::isValidOffer)
        .min(Comparator
            .comparing(PartnerBankAnswer::getFundingMarginPercent)
            .thenComparing(answer -> order.indexOf(answer.getPartnerBankId())));

  }

}
