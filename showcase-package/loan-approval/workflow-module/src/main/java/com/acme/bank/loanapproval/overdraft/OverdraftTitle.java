package com.acme.bank.loanapproval.overdraft;

import java.util.Map;

import com.acme.bank.loanapproval.CaseTitle;

/**
 * The words the cockpit shows about an overdraft request, in English and in German. The cockpit
 * picks the language of the user. The case is "Überziehungsrahmen" in every German text.
 */
final class OverdraftTitle {

  private OverdraftTitle() {
  }

  /**
   * The title of the case, for example "Overdraft request OD-2026-000042, Jane Roe, 1,500.00 EUR".
   *
   * @param overdraftRequest The overdraft request.
   * @return The title per language code.
   */
  static Map<String, String> of(
      final OverdraftRequest overdraftRequest) {

    final var limit = CaseTitle.amountPerLanguage(overdraftRequest.getRequestedLimit());
    return Map.of(
        "en", "Overdraft request " + overdraftRequest.getOverdraftRequestNumber() + ", "
            + overdraftRequest.customerName() + ", " + limit.get("en"),
        "de", "Überziehungsrahmen " + overdraftRequest.getOverdraftRequestNumber() + ", "
            + overdraftRequest.customerName() + ", " + limit.get("de"));

  }

}
