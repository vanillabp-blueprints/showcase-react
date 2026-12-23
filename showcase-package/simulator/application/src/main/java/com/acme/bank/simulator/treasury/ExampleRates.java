package com.acme.bank.simulator.treasury;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import com.acme.bank.externalsystems.interestrates.api.client.model.Publication;
import com.acme.bank.externalsystems.interestrates.api.client.model.PublicationRatesInner;
import com.acme.bank.externalsystems.interestrates.api.client.model.PublicationRatesInner.RiskClassEnum;

/**
 * The publication of the simulated treasury: the six rates of the example in the requirement,
 * each plus a shift. The shift lets a test tell one publication from another.
 */
final class ExampleRates {

  private ExampleRates() {
  }

  /**
   * Builds a publication.
   *
   * @param publicationId The id of the publication.
   * @param shift         Percent points added to every rate.
   * @return The publication, published now.
   */
  static Publication publication(
      final String publicationId,
      final BigDecimal shift) {

    return new Publication(publicationId, OffsetDateTime.now(), LocalDate.now(), List.of(
        rate(RiskClassEnum.LOW, 12, 60, "4.90", shift),
        rate(RiskClassEnum.LOW, 61, 120, "5.20", shift),
        rate(RiskClassEnum.MEDIUM, 12, 60, "5.40", shift),
        rate(RiskClassEnum.MEDIUM, 61, 120, "5.80", shift),
        rate(RiskClassEnum.HIGH, 12, 60, "6.90", shift),
        rate(RiskClassEnum.HIGH, 61, 120, "7.40", shift)));

  }

  private static PublicationRatesInner rate(
      final RiskClassEnum riskClass,
      final int from,
      final int to,
      final String ratePercent,
      final BigDecimal shift) {

    return new PublicationRatesInner(riskClass, from, to, new BigDecimal(ratePercent).add(shift));

  }

}
