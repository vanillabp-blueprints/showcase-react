package com.acme.bank.loanapproval.creditcheck;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("The titles of a credit check are in English and in German")
class CreditCheckGermanTitlesTest {

  private static CreditCheck janeRoe() {

    return CreditCheck
        .builder()
        .creditCheckNumber("CC-2026-004711")
        .customerFirstName("Jane")
        .customerLastName("Roe")
        .build();

  }

  @Test
  @DisplayName("AC-50 the case title of a credit check is the one of 11.2")
  void caseTitle() {

    assertThat(CreditCheckTitle.of(janeRoe())).containsExactlyInAnyOrderEntriesOf(Map.of(
        "en", "Credit check CC-2026-004711, Jane Roe",
        "de", "Bonitätsprüfung CC-2026-004711, Jane Roe"));

  }

  @Test
  @DisplayName("AC-50 the title of Rate customer manually is the one of 11.2")
  void rateManuallyTitle() {

    assertThat(CreditCheckTitle.rateManually(janeRoe())).containsExactlyInAnyOrderEntriesOf(Map.of(
        "en", "Rate Jane Roe manually, the agency did not answer",
        "de", "Jane Roe manuell bewerten, die Auskunftei hat nicht geantwortet"));

  }

}
