package com.acme.bank.loanapproval.rates;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.acme.bank.loanapproval.model.RiskClass;

@DisplayName("A publication has one rate per risk class and term band")
class InterestRatePublicationTest {

  private static List<InterestRate> example() {

    return new ArrayList<>(List.of(
        new InterestRate(RiskClass.LOW, 12, 60, new BigDecimal("4.90")),
        new InterestRate(RiskClass.LOW, 61, 120, new BigDecimal("5.20")),
        new InterestRate(RiskClass.MEDIUM, 12, 60, new BigDecimal("5.40")),
        new InterestRate(RiskClass.MEDIUM, 61, 120, new BigDecimal("5.80")),
        new InterestRate(RiskClass.HIGH, 12, 60, new BigDecimal("6.90")),
        new InterestRate(RiskClass.HIGH, 61, 120, new BigDecimal("7.40"))));

  }

  private static InterestRatePublication publicationOf(
      final List<InterestRate> rates) {

    return InterestRatePublication
        .builder()
        .publicationId("TR-TEST")
        .rates(rates)
        .build();

  }

  @ParameterizedTest(name = "AC-31 {0} and {1} months take the rate {2} %")
  @CsvSource({
      "LOW, 12, 4.90", "LOW, 60, 4.90", "LOW, 61, 5.20", "LOW, 120, 5.20",
      "MEDIUM, 12, 5.40", "MEDIUM, 60, 5.40", "MEDIUM, 61, 5.80", "MEDIUM, 120, 5.80",
      "HIGH, 12, 6.90", "HIGH, 60, 6.90", "HIGH, 61, 7.40", "HIGH, 120, 7.40"})
  void everyBandIsFoundAtItsEdges(
      final RiskClass riskClass,
      final int termMonths,
      final String expected) {

    assertThat(publicationOf(example()).rateFor(riskClass, termMonths).orElseThrow())
        .isEqualByComparingTo(expected);

  }

  @ParameterizedTest(name = "AC-31 {0} and {1} months have no rate")
  @CsvSource({"LOW, 11", "LOW, 121", "REJECT, 24"})
  void aLoanOutsideTheBandsHasNoRate(
      final RiskClass riskClass,
      final int termMonths) {

    assertThat(publicationOf(example()).rateFor(riskClass, termMonths)).isEmpty();

  }

  @Test
  @DisplayName("AC-30 a complete publication has nothing to complain about")
  void aCompletePublicationIsValid() {

    assertThat(PublicationRules.problemOf(example())).isEmpty();

  }

  @Test
  @DisplayName("AC-30 a missing band is named with its risk class and its terms")
  void aMissingBandIsNamed() {

    final var rates = example();
    rates.remove(5);

    assertThat(PublicationRules.problemOf(rates))
        .contains("Risk class HIGH has no rate for terms from 61 to 120 months.");

  }

  @Test
  @DisplayName("AC-30 a gap in the middle is named")
  void aGapIsNamed() {

    final var rates = example();
    rates.set(0, new InterestRate(RiskClass.LOW, 12, 40, new BigDecimal("4.90")));

    assertThat(PublicationRules.problemOf(rates))
        .contains("Risk class LOW has no rate for terms from 41 to 60 months.");

  }

  @Test
  @DisplayName("AC-30 overlapping bands are named")
  void overlappingBandsAreNamed() {

    final var rates = example();
    rates.add(new InterestRate(RiskClass.MEDIUM, 100, 120, new BigDecimal("6.00")));

    assertThat(PublicationRules.problemOf(rates))
        .contains("Risk class MEDIUM has rates which overlap at month 100.");

  }

  @Test
  @DisplayName("AC-30 a band outside 12 to 120 months or a negative rate is not valid")
  void bandsOutsideTheTermsAreNotValid() {

    final var outside = example();
    outside.add(new InterestRate(RiskClass.HIGH, 121, 130, new BigDecimal("8.00")));
    assertThat(PublicationRules.problemOf(outside)).isPresent();

    final var negative = example();
    negative.set(0, new InterestRate(RiskClass.LOW, 12, 60, new BigDecimal("-1.00")));
    assertThat(PublicationRules.problemOf(negative)).isPresent();

  }

}
