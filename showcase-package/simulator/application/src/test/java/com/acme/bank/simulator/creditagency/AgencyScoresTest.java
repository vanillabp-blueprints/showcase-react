package com.acme.bank.simulator.creditagency;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Optional;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.acme.bank.externalsystems.creditrating.api.server.model.InquiryPurpose;

@DisplayName("The simulated credit agency gives the scores of the test customers")
class AgencyScoresTest {

  @ParameterizedTest(name = "AC-13 {0} gets {1} for a new credit")
  @CsvSource({ "C-100001,820", "C-100002,680", "C-100003,700", "C-100004,650", "C-100006,350", "C-100007,520",
      "C-100008,790" })
  void everyTestCustomerGetsTheScoreOfTheTable(
      final String customerNumber,
      final int score) {

    assertThat(AgencyScores.of(customerNumber, InquiryPurpose.NEW_CREDIT)).contains(score);

  }

  @Test
  @DisplayName("AC-13 Paula Slow never gets an answer, whatever the purpose")
  void paulaSlowNeverGetsAnAnswer() {

    for (final var purpose : InquiryPurpose.values()) {
      assertThat(AgencyScores.of("C-100005", purpose)).isEmpty();
    }

  }

  @Test
  @DisplayName("AC-44 the loan of Jane Roe is rated 480 when the bank monitors its portfolio")
  void janeRoeIsRatedLowerInAPortfolioReview() {

    assertThat(AgencyScores.of("C-100001", InquiryPurpose.PORTFOLIO_MONITORING)).contains(480);

  }

  @ParameterizedTest(name = "13.2 {0} keeps its score for an overdraft and for portfolio monitoring")
  @CsvSource({ "C-100002,680", "C-100003,700", "C-100004,650", "C-100006,350", "C-100007,520", "C-100008,790" })
  void everybodyElseKeepsTheScoreOfTheTable(
      final String customerNumber,
      final int score) {

    assertThat(AgencyScores.of(customerNumber, InquiryPurpose.OVERDRAFT)).contains(score);
    assertThat(AgencyScores.of(customerNumber, InquiryPurpose.PORTFOLIO_MONITORING)).contains(score);

  }

  @Test
  @DisplayName("AC-13 a customer the agency does not know gets a middle score")
  void anUnknownCustomerGetsAMiddleScore() {

    assertThat(AgencyScores.of("C-999999", InquiryPurpose.NEW_CREDIT)).isEqualTo(Optional.of(500));

  }

}
