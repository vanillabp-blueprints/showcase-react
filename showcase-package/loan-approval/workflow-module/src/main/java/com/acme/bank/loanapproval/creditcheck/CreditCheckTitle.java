package com.acme.bank.loanapproval.creditcheck;

import java.util.Map;

/**
 * The words the cockpit shows about a credit check, in English and in German. The cockpit picks
 * the language of the user.
 */
final class CreditCheckTitle {

  private CreditCheckTitle() {
  }

  /**
   * The title of the case, for example "Credit check CC-2026-004711, Jane Roe".
   *
   * @param creditCheck The credit check.
   * @return The title per language code.
   */
  static Map<String, String> of(
      final CreditCheck creditCheck) {

    return Map.of(
        "en", "Credit check " + creditCheck.getCreditCheckNumber() + ", " + creditCheck.customerName(),
        "de", "Bonitätsprüfung " + creditCheck.getCreditCheckNumber() + ", " + creditCheck.customerName());

  }

  /**
   * The title of the user task "Rate customer manually", for example "Rate Jane Roe manually, the
   * agency did not answer".
   *
   * @param creditCheck The credit check.
   * @return The title per language code.
   */
  static Map<String, String> rateManually(
      final CreditCheck creditCheck) {

    return Map.of(
        "en", "Rate " + creditCheck.customerName() + " manually, the agency did not answer",
        "de", creditCheck.customerName() + " manuell bewerten, die Auskunftei hat nicht geantwortet");

  }

}
