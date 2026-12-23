package com.acme.bank.loanapproval.overdraft;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

@DisplayName("The granted overdraft limit is a share of the requested limit, rounded down to full 100 EUR")
class OverdraftLimitRulesTest {

  @ParameterizedTest(name = "AC-40 {0} EUR requested and {1} percent grant {2} EUR")
  @CsvSource({
      "1500.00, 50, 700.00",
      "1500.00, 100, 1500.00",
      "10000.00, 25, 2500.00",
      "600.00, 25, 100.00",
      "500.00, 50, 200.00",
      "700.00, 25, 100.00",
      "900.00, 0, 0.00"})
  void theShareIsRoundedDownToFullHundreds(
      final String requested,
      final int sharePercent,
      final String granted) {

    assertThat(OverdraftLimitRules.grantedLimit(new BigDecimal(requested), sharePercent))
        .isEqualByComparingTo(granted);

  }

  @ParameterizedTest(name = "AC-41 a limit of {0} EUR is granted: {1}")
  @CsvSource({
      "199.99, false",
      "100.00, false",
      "0.00, false",
      "200.00, true",
      "700.00, true"})
  void aLimitBelow200EuroIsNoLimit(
      final String limit,
      final boolean granted) {

    assertThat(OverdraftLimitRules.isGranted(new BigDecimal(limit))).isEqualTo(granted);

  }

  @Test
  @DisplayName("AC-41 the example of 600 EUR and a score of 450: 25 percent is 150 EUR, rounded down 100 EUR, rejected")
  void theExampleOfTheRequirementIsRejected() {

    final var limit = OverdraftLimitRules.grantedLimit(new BigDecimal("600.00"), 25);

    assertThat(limit).isEqualByComparingTo("100.00");
    assertThat(OverdraftLimitRules.isGranted(limit)).isFalse();

  }

  @Test
  @DisplayName("AC-40 an overdraft request without a decision is not granted: the path which spends no money")
  void withoutDecisionNothingIsGranted() {

    assertThat(OverdraftRequest.builder().build().isLimitGranted()).isFalse();
    assertThat(OverdraftRequest.builder().build().getScore()).isZero();

  }

}
