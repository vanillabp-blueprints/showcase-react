package com.acme.bank.loanapproval.rates;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

@DisplayName("The monthly instalment is an annuity, rounded half up to the cent")
class AnnuityTest {

  @Test
  @DisplayName("AC-31 25,000.00 EUR, 60 months and 5.40 % give 476.38 EUR per month")
  void theExampleOfTheRequirement() {

    assertThat(Annuity.monthlyInstalment(new BigDecimal("25000.00"), new BigDecimal("5.40"), 60))
        .isEqualByComparingTo("476.38");

  }

  @ParameterizedTest(name = "AC-31 {0} EUR, {2} months and {1} % give {3} EUR per month")
  @CsvSource({
      "4000.00, 4.90, 24, 175.31",
      "4000.00, 5.90, 24, 177.10",
      "4000.00, 7.90, 24, 180.73",
      "4000.00, 4.90, 70, 65.81",
      "10000.00, 0.00, 10, 1000.00"})
  void otherLoans(
      final String amount,
      final String ratePercent,
      final int termMonths,
      final String expected) {

    assertThat(Annuity.monthlyInstalment(new BigDecimal(amount), new BigDecimal(ratePercent), termMonths))
        .isEqualByComparingTo(expected);

  }

  @Test
  @DisplayName("AC-31 the instalment has two decimals")
  void theInstalmentHasTwoDecimals() {

    assertThat(Annuity
        .monthlyInstalment(new BigDecimal("25000.00"), new BigDecimal("5.40"), 60)
        .scale()).isEqualTo(2);

  }

}
