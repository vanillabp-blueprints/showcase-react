package com.acme.bank.loanapproval.model;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

/**
 * The document types a loan needs before it can go on. The amount decides, as requirement 6 says:
 * every loan needs the identity document and a proof of income, a loan of 10,000.00 EUR or more
 * also bank statements, and a loan of 100,000.00 EUR or more also a collateral document.
 */
public final class RequiredDocuments {

  private static final BigDecimal BANK_STATEMENTS_FROM = new BigDecimal("10000.00");

  private static final BigDecimal COLLATERAL_FROM = new BigDecimal("100000.00");

  private RequiredDocuments() {
  }

  /**
   * The document types a loan of this amount needs.
   *
   * @param amount The amount in EUR.
   * @return The required types.
   */
  public static List<DocumentType> forAmount(
      final BigDecimal amount) {

    final var required = new ArrayList<>(List.of(DocumentType.IDENTITY_DOCUMENT, DocumentType.PROOF_OF_INCOME));
    if (amount.compareTo(BANK_STATEMENTS_FROM) >= 0) {
      required.add(DocumentType.BANK_STATEMENTS);
    }
    if (amount.compareTo(COLLATERAL_FROM) >= 0) {
      required.add(DocumentType.COLLATERAL_DOCUMENT);
    }
    return required;

  }

}
