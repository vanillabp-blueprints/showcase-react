package com.acme.bank.loanapproval.rates;

import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

import com.acme.bank.loanapproval.model.RiskClass;

/**
 * What makes a publication valid: every risk class which has a rate has rates for the whole term
 * from 12 to 120 months, without gaps and without overlaps, and no rate is negative.
 */
public final class PublicationRules {

  static final int SHORTEST_TERM = 12;

  static final int LONGEST_TERM = 120;

  /** The risk classes a loan can be priced in. REJECT never gets an offer. */
  private static final List<RiskClass> PRICED = List.of(RiskClass.LOW, RiskClass.MEDIUM, RiskClass.HIGH);

  private PublicationRules() {
  }

  /**
   * Looks for the first thing wrong with a publication.
   *
   * @param rates The rates of the publication.
   * @return The problem in words, or nothing if the publication is valid.
   */
  public static Optional<String> problemOf(
      final List<InterestRate> rates) {

    for (final var riskClass : PRICED) {
      final var problem = problemOf(riskClass, rates
          .stream()
          .filter(rate -> rate.riskClass() == riskClass)
          .sorted(Comparator.comparingInt(InterestRate::termFromMonths))
          .toList());
      if (problem.isPresent()) {
        return problem;
      }
    }
    return Optional.empty();

  }

  private static Optional<String> problemOf(
      final RiskClass riskClass,
      final List<InterestRate> bands) {

    var nextTerm = SHORTEST_TERM;
    for (final var band : bands) {
      if ((band.termFromMonths() > band.termToMonths()) || (band.termFromMonths() < SHORTEST_TERM)
          || (band.termToMonths() > LONGEST_TERM) || (band.ratePercent() == null)
          || (band.ratePercent().compareTo(BigDecimal.ZERO) < 0)) {
        return Optional.of("Risk class " + riskClass + " has a rate which is not valid for terms from "
            + band.termFromMonths() + " to " + band.termToMonths() + " months.");
      }
      if (band.termFromMonths() > nextTerm) {
        return Optional.of(noRate(riskClass, nextTerm, band.termFromMonths() - 1));
      }
      if (band.termFromMonths() < nextTerm) {
        return Optional.of("Risk class " + riskClass + " has rates which overlap at month "
            + band.termFromMonths() + ".");
      }
      nextTerm = band.termToMonths() + 1;
    }
    return nextTerm <= LONGEST_TERM
        ? Optional.of(noRate(riskClass, nextTerm, LONGEST_TERM))
        : Optional.empty();

  }

  private static String noRate(
      final RiskClass riskClass,
      final int from,
      final int to) {

    return "Risk class " + riskClass + " has no rate for terms from " + from + " to " + to + " months.";

  }

}
