package com.acme.bank.loanmaintenance.review;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.acme.bank.loanmaintenance.model.ReviewKind;
import com.acme.bank.loanmaintenance.register.LoanRegisterEntry;

@DisplayName("Which loans a portfolio review takes (requirement 9.3)")
class LoanSelectionRulesTest {

  private static final LocalDate TODAY = LocalDate.of(2026, 12, 1);

  private static LoanRegisterEntry loan(
      final String account,
      final LocalDate payoutDate,
      final LocalDate lastReviewDate,
      final boolean onWatchList) {

    return LoanRegisterEntry
        .builder()
        .loanAccountNumber(account)
        .amount(new BigDecimal("1000.00"))
        .payoutDate(payoutDate)
        .lastReviewDate(lastReviewDate)
        .onWatchList(onWatchList)
        .build();

  }

  private static List<String> scheduled(
      final Set<String> runningElsewhere,
      final LoanRegisterEntry... loans) {

    return LoanSelectionRules
        .select(ReviewKind.SCHEDULED, List.of(loans), runningElsewhere, TODAY)
        .stream()
        .map(LoanRegisterEntry::getLoanAccountNumber)
        .toList();

  }

  @Test
  @DisplayName("AC-42 a loan reviewed 12 months ago is due, one reviewed 12 months less a day ago is not")
  void twelveMonthsSinceTheLastReview() {

    assertThat(scheduled(Set.of(),
        loan("exactly", TODAY.minusYears(5), TODAY.minusMonths(12), false),
        loan("almost", TODAY.minusYears(5), TODAY.minusMonths(12).plusDays(1), false))).containsExactly("exactly");

  }

  @Test
  @DisplayName("AC-42 a loan which was never reviewed counts from its payout date")
  void neverReviewedCountsFromThePayout() {

    assertThat(scheduled(Set.of(),
        loan("old", TODAY.minusMonths(14), null, false),
        loan("new", TODAY.minusMonths(3), null, false))).containsExactly("old");

  }

  @Test
  @DisplayName("AC-42 a loan on the watch list is due one month after its last review")
  void watchListOneMonth() {

    assertThat(scheduled(Set.of(),
        loan("due", TODAY.minusYears(2), TODAY.minusMonths(1), true),
        loan("not-yet", TODAY.minusYears(2), TODAY.minusMonths(1).plusDays(1), true),
        loan("not-on-the-list", TODAY.minusYears(2), TODAY.minusMonths(1), false))).containsExactly("due");

  }

  @Test
  @DisplayName("AC-42 a loan without any date commits the bank to nothing: it is not taken")
  void withoutDatesNotTaken() {

    assertThat(scheduled(Set.of(), loan("no-dates", null, null, false), loan("no-dates-watched", null, null, true))).isEmpty();

  }

  @Test
  @DisplayName("AC-43 a requested review takes every loan")
  void requestedTakesEverything() {

    final var all = List.of(
        loan("a", TODAY.minusDays(1), null, false),
        loan("b", null, null, false),
        loan("c", TODAY.minusYears(3), TODAY.minusYears(2), true));

    assertThat(LoanSelectionRules.select(ReviewKind.REQUESTED, all, Set.of(), TODAY)).hasSize(3);

  }

  @Test
  @DisplayName("AC-43 a loan which is part of another running review is skipped, whatever the kind")
  void runningElsewhereIsSkipped() {

    final var all = List.of(
        loan("a", TODAY.minusYears(3), null, false),
        loan("b", TODAY.minusYears(3), null, false));

    assertThat(scheduled(Set.of("a"), all.toArray(LoanRegisterEntry[]::new))).containsExactly("b");
    assertThat(LoanSelectionRules.select(ReviewKind.REQUESTED, all, Set.of("a", "b"), TODAY)).isEmpty();

  }

}
