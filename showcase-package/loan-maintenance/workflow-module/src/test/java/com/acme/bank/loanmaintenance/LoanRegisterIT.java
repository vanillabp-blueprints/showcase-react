package com.acme.bank.loanmaintenance;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import java.util.stream.IntStream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.acme.bank.interaction.PaidOutLoan;
import com.acme.bank.interaction.PaidOutLoans;
import com.acme.bank.loanmaintenance.register.LoanRegisterEntries;

@DisplayName("The register of loan-maintenance takes the loans which loan-approval paid out")
class LoanRegisterIT extends ScenarioTest {

  /** loan-approval calls the module through this interface and knows nothing else of it. */
  @Autowired
  private PaidOutLoans paidOutLoans;

  @Autowired
  private LoanRegisterEntries register;

  private static PaidOutLoan loanOf(
      final String loanAccountNumber) {

    return new PaidOutLoan(loanAccountNumber, "LR-2026-000123", "C-100001", "Jane Roe", new BigDecimal("25000.00"), 60,
        LocalDate.of(2026, 12, 15), 820);

  }

  @Test
  @DisplayName("AC-36 9.1 a paid-out loan enters the register with all its fields: nothing reviewed, not on the watch list")
  void aPaidOutLoanEntersTheRegisterWithAllFieldsOfTheRequirement() {

    final var account = "LA-IT-" + UUID.randomUUID();

    paidOutLoans.register(loanOf(account));

    final var entry = register
        .findById(account)
        .orElseThrow();
    assertThat(entry.getLoanAccountNumber()).isEqualTo(account);
    assertThat(entry.getLoanRequestNumber()).isEqualTo("LR-2026-000123");
    assertThat(entry.getCustomerNumber()).isEqualTo("C-100001");
    assertThat(entry.getCustomerName()).isEqualTo("Jane Roe");
    assertThat(entry.getAmount()).isEqualByComparingTo("25000.00");
    assertThat(entry.getTermMonths()).isEqualTo(60);
    assertThat(entry.getPayoutDate()).isEqualTo(LocalDate.of(2026, 12, 15));
    assertThat(entry.getScoreAtPayout()).isEqualTo(820);
    assertThat(entry.getLastKnownScore()).as("until a review finds another score, the last known is the first").isEqualTo(820);
    assertThat(entry.getLastReviewDate()).isNull();
    assertThat(entry.isOnWatchList()).isFalse();

  }

  @Test
  @DisplayName("AC-36 telling the module again about the same loan account changes nothing, also not what a review wrote")
  void tellingAgainChangesNothing() {

    final var account = "LA-IT-" + UUID.randomUUID();
    paidOutLoans.register(loanOf(account));
    final var reviewed = register
        .findById(account)
        .orElseThrow();
    reviewed.setLastReviewDate(LocalDate.of(2027, 1, 5));
    reviewed.setLastKnownScore(480);
    reviewed.setOnWatchList(true);
    register.save(reviewed);

    paidOutLoans.register(loanOf(account));

    final var entry = register
        .findById(account)
        .orElseThrow();
    assertThat(entry.getLastReviewDate()).isEqualTo(LocalDate.of(2027, 1, 5));
    assertThat(entry.getLastKnownScore()).isEqualTo(480);
    assertThat(entry.isOnWatchList()).isTrue();
    assertThat(register.findAll().stream().filter(found -> found.getLoanAccountNumber().equals(account))).hasSize(1);

  }

  @Test
  @DisplayName("AC-36 two loans of one customer are two entries")
  void everyLoanAccountIsAnEntryOfItsOwn() {

    final var accounts = IntStream
        .range(0, 2)
        .mapToObj(index -> "LA-IT-" + UUID.randomUUID())
        .toList();

    accounts.forEach(account -> paidOutLoans.register(loanOf(account)));

    assertThat(register.findAllById(accounts)).hasSize(2);

  }

}
