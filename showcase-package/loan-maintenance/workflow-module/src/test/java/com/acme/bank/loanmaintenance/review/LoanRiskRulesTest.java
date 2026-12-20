package com.acme.bank.loanmaintenance.review;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.acme.bank.loanmaintenance.model.LoanDecision;
import com.acme.bank.loanmaintenance.review.ReviewRefusedException.Problem;

@DisplayName("Which loans are at risk, and what a risk analyst may enter (requirements 9.3 and 11.3)")
class LoanRiskRulesTest {

  @ParameterizedTest(name = "from {0} to {1} is at risk: {2}")
  @CsvSource({
      "820, 480, true",
      "820, 499, true",
      "520, 500, false",
      "499, 499, true",
      "780, 680, true",
      "770, 680, false",
      "700, 680, false",
      "600, 700, false",
      "520, 420, true",
  })
  @DisplayName("9.3 a loan is at risk when the new score is below 500 or 100 points or more below the last known score")
  void aLoanIsAtRiskBelow500OrAfterADropOf100(
      final int oldScore,
      final int newScore,
      final boolean atRisk) {

    assertThat(LoanRiskRules.isAtRisk(oldScore, newScore)).isEqualTo(atRisk);

  }

  @Test
  @DisplayName("11.3 a decision is required")
  void aDecisionIsRequired() {

    assertThat(LoanRiskRules.problemsOf(null, "Comment", false)).containsExactly(new Problem("decision", "MISSING"));

  }

  @Test
  @DisplayName("11.3 No action needs no comment, every other decision does")
  void aCommentIsRequiredUnlessNoAction() {

    assertThat(LoanRiskRules.problemsOf(LoanDecision.NO_ACTION, null, false)).isEmpty();
    assertThat(LoanRiskRules.problemsOf(LoanDecision.NO_ACTION, "  ", false)).isEmpty();
    assertThat(LoanRiskRules.problemsOf(LoanDecision.PUT_ON_WATCH_LIST, null, false))
        .containsExactly(new Problem("comment", "MISSING"));
    assertThat(LoanRiskRules.problemsOf(LoanDecision.PUT_ON_WATCH_LIST, "   ", false))
        .containsExactly(new Problem("comment", "MISSING"));
    assertThat(LoanRiskRules.problemsOf(LoanDecision.TAKE_OFF_WATCH_LIST, "Paid", true)).isEmpty();

  }

  @Test
  @DisplayName("11.3 a comment has at most 1,000 characters, also after No action")
  void aCommentHasAtMost1000Characters() {

    assertThat(LoanRiskRules.problemsOf(LoanDecision.PUT_ON_WATCH_LIST, "x".repeat(1000), false)).isEmpty();
    assertThat(LoanRiskRules.problemsOf(LoanDecision.PUT_ON_WATCH_LIST, "x".repeat(1001), false))
        .containsExactly(new Problem("comment", "TOO_LONG"));
    assertThat(LoanRiskRules.problemsOf(LoanDecision.NO_ACTION, "x".repeat(1001), false))
        .containsExactly(new Problem("comment", "TOO_LONG"));

  }

  @Test
  @DisplayName("11.3 Take off watch list is only for a loan which is on it")
  void takeOffIsOnlyForALoanOnTheWatchList() {

    assertThat(LoanRiskRules.problemsOf(LoanDecision.TAKE_OFF_WATCH_LIST, "Paid", false))
        .containsExactly(new Problem("decision", "NOT_ON_WATCH_LIST"));

  }

  @Test
  @DisplayName("11.3 every wrong field is named at once")
  void everyWrongFieldIsNamed() {

    assertThat(LoanRiskRules.problemsOf(null, "x".repeat(1001), false)).containsExactly(
        new Problem("decision", "MISSING"),
        new Problem("comment", "TOO_LONG"));

  }

}
