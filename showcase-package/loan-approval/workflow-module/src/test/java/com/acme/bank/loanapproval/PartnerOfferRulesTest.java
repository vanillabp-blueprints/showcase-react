package com.acme.bank.loanapproval;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.acme.bank.loanapproval.config.LoanApprovalProperties;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.PartnerBankAnswer;
import com.acme.bank.loanapproval.model.PartnerOfferRules;
import com.acme.bank.loanapproval.partner.PartnerRequestReference;

@DisplayName("A partner bank's offer is valid with exactly half the amount and 30 days, and the lowest margin wins")
class PartnerOfferRulesTest {

  private static final BigDecimal LOAN = new BigDecimal("150000.00");

  private static final LocalDate TODAY = LocalDate.of(2026, 12, 1);

  private static PartnerBankAnswer offer(
      final String partnerBankId,
      final String margin,
      final boolean valid) {

    final var answer = PartnerBankAnswer.asked("LR-2026-000001-" + partnerBankId, partnerBankId, "X-1", OffsetDateTime.now());
    answer.takeOffer(new BigDecimal(margin), new BigDecimal("75000.00"), TODAY.plusDays(60), valid, OffsetDateTime.now());
    return answer;

  }

  @Test
  @DisplayName("the share a partner bank is asked for is half of the loan, to the cent")
  void theShareIsHalfOfTheLoan() {

    assertThat(PartnerOfferRules.shareOf(LOAN)).isEqualByComparingTo("75000.00");
    assertThat(PartnerOfferRules.shareOf(new BigDecimal("100000.01"))).isEqualByComparingTo("50000.01");

  }

  @Test
  @DisplayName("an offer is valid with exactly half the amount, held for 30 days after the day it arrived")
  void anOfferNeedsHalfTheAmountAndThirtyDays() {

    final var half = new BigDecimal("75000.00");
    final var margin = new BigDecimal("1.10");

    assertThat(PartnerOfferRules.isValid(LOAN, half, margin, TODAY.plusDays(30), TODAY)).isTrue();
    assertThat(PartnerOfferRules.isValid(LOAN, half, margin, TODAY.plusDays(29), TODAY)).isFalse();
    assertThat(PartnerOfferRules.isValid(LOAN, new BigDecimal("74999.99"), margin, TODAY.plusDays(60), TODAY)).isFalse();
    assertThat(PartnerOfferRules.isValid(LOAN, new BigDecimal("75000.01"), margin, TODAY.plusDays(60), TODAY)).isFalse();

  }

  @Test
  @DisplayName("an offer with a missing value is not valid: a missing value commits to nothing")
  void aMissingValueIsNoValidOffer() {

    final var half = new BigDecimal("75000.00");
    final var margin = new BigDecimal("1.10");
    final var until = TODAY.plusDays(60);

    assertThat(PartnerOfferRules.isValid(null, half, margin, until, TODAY)).isFalse();
    assertThat(PartnerOfferRules.isValid(LOAN, null, margin, until, TODAY)).isFalse();
    assertThat(PartnerOfferRules.isValid(LOAN, half, null, until, TODAY)).isFalse();
    assertThat(PartnerOfferRules.isValid(LOAN, half, margin, null, TODAY)).isFalse();

  }

  @Test
  @DisplayName("the valid offer with the lowest margin is chosen")
  void theLowestMarginWins() {

    final var best = PartnerOfferRules.best(
        List.of(offer("PB-NORTH", "1.10", true), offer("PB-SOUTH", "0.95", true), offer("PB-EAST", "0.50", false)),
        List.of("PB-NORTH", "PB-SOUTH", "PB-EAST"));

    assertThat(best)
        .get()
        .extracting(PartnerBankAnswer::getPartnerBankId)
        .isEqualTo("PB-SOUTH");

  }

  @Test
  @DisplayName("with the same margin the partner bank which was asked first is chosen")
  void aTieGoesToTheFirst() {

    final var answers = List.of(offer("PB-SOUTH", "1.00", true), offer("PB-NORTH", "1.0", true));

    assertThat(PartnerOfferRules.best(answers, List.of("PB-NORTH", "PB-SOUTH", "PB-EAST")))
        .get()
        .extracting(PartnerBankAnswer::getPartnerBankId)
        .isEqualTo("PB-NORTH");

  }

  @Test
  @DisplayName("refusals, open requests and invalid offers give no choice")
  void withoutAValidOfferNobodyIsChosen() {

    final var refused = PartnerBankAnswer.asked("LR-2026-000001-PB-EAST", "PB-EAST", "E-1", OffsetDateTime.now());
    refused.takeRefusal("No", OffsetDateTime.now());
    final var asked = PartnerBankAnswer.asked("LR-2026-000001-PB-SOUTH", "PB-SOUTH", "S-1", OffsetDateTime.now());

    assertThat(PartnerOfferRules.best(List.of(refused, asked, offer("PB-NORTH", "1.10", false)), List.of("PB-NORTH")))
        .isEmpty();
    assertThat(PartnerOfferRules.best(List.of(), List.of())).isEmpty();

  }

  @Test
  @DisplayName("the gateway 'Offer found?' says no until a partner bank was chosen, and the letter then names the reason")
  void theGatewayAndTheReasonFollowTheChoice() {

    final var loanRequest = Aggregate.builder().build();
    assertThat(loanRequest.isOfferFound()).isFalse();

    loanRequest.takePartnerChoice(null);
    assertThat(loanRequest.isOfferFound()).isFalse();
    assertThat(loanRequest.getRejectionReason()).isEqualTo("NO_PARTNER_BANK");

    loanRequest.takePartnerChoice("PB-SOUTH");
    assertThat(loanRequest.isOfferFound()).isTrue();
    assertThat(loanRequest.getPartnerBankId()).isEqualTo("PB-SOUTH");

  }

  @Test
  @DisplayName("the partner banks of a request are named by the reference, which ends with the id of the partner bank")
  void theReferenceNamesTheLoanRequest() {

    assertThat(PartnerRequestReference.of("LR-2026-000123", "PB-NORTH")).isEqualTo("LR-2026-000123-PB-NORTH");
    assertThat(PartnerRequestReference.loanRequestNumberOf("LR-2026-000123-PB-NORTH")).contains("LR-2026-000123");
    assertThat(PartnerRequestReference.loanRequestNumberOf("LR-2026-000123-CONTRACT-1")).isEmpty();
    assertThat(PartnerRequestReference.loanRequestNumberOf(null)).isEmpty();

  }

  @Test
  @DisplayName("all three partner banks are active unless the configuration lists others, and only the listed ones are asked")
  void theActivePartnerBanksComeFromTheConfiguration() {

    final var defaults = new LoanApprovalProperties(null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null);
    final var south = new LoanApprovalProperties(null, null, null, null, null, null, null, null, null, null, null, null, null,
        List.of("PB-SOUTH"), null, null);

    assertThat(defaults.activePartnerBanks()).containsExactly("PB-NORTH", "PB-SOUTH", "PB-EAST");
    assertThat(defaults.partnerReminderAfter()).as("AC-26 the reminder after 2 days").isEqualTo(java.time.Duration.ofDays(2));
    assertThat(defaults.partnerAnswerWithin()).as("AC-27 the deadline after 3 days").isEqualTo(java.time.Duration.ofDays(3));
    assertThat(south.activePartnerBanks()).containsExactly("PB-SOUTH");

  }

}
