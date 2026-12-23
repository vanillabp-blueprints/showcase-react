package com.acme.bank.loanapproval;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.acme.bank.loanapproval.model.Aggregate;

@DisplayName("A partner share is needed from 100,000.00 EUR on, and a missing amount needs none")
class PartnerShareTest {

  private static boolean needed(
      final String amount) {

    return Aggregate
        .builder()
        .amount(amount == null ? null : new BigDecimal(amount))
        .build()
        .isPartnerShareNeeded();

  }

  @Test
  @DisplayName("the gateway 'Partner share needed?' says no below 100,000.00 EUR and yes from there on")
  void theLimitIs100000() {

    assertThat(needed("99999.99")).isFalse();
    assertThat(needed("100000.00")).isTrue();
    assertThat(needed("150000.00")).isTrue();

  }

  @Test
  @DisplayName("a missing amount takes the path which commits to nothing: no partner share")
  void aMissingAmountNeedsNoShare() {

    assertThat(needed(null)).isFalse();

  }

}
