package com.acme.bank.testdriver.loanapproval;

import java.math.BigDecimal;
import java.util.List;

import com.acme.bank.loanapproval.api.client.model.DocumentHandedIn;
import com.acme.bank.loanapproval.api.client.model.DocumentType;

/**
 * A customer who asks for a loan, and the documents the customer handed in. Each customer of the
 * simulated systems (13.2) behaves in a way of its own, so the demo point decides who asks.
 *
 * @param customerNumber The number of a test customer.
 * @param amount         The amount in EUR.
 * @param documents      The documents the loan needs for this amount.
 */
record Applicant(
    String customerNumber,
    BigDecimal amount,
    List<DocumentHandedIn> documents) {

  private static final DocumentHandedIn IDENTITY = new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-1001");

  private static final DocumentHandedIn INCOME = new DocumentHandedIn(DocumentType.PROOF_OF_INCOME, "ARC-1002");

  private static final DocumentHandedIn BANK_STATEMENTS = new DocumentHandedIn(DocumentType.BANK_STATEMENTS, "ARC-1003");

  private static final DocumentHandedIn COLLATERAL = new DocumentHandedIn(DocumentType.COLLATERAL_DOCUMENT, "ARC-1004");

  /** Jane Roe: score 820 at once and signs at once. 25,000.00 EUR is a LOW risk and needs three documents. */
  static final Applicant JANE_ROE = new Applicant("C-100001", new BigDecimal("25000.00"), List.of(IDENTITY, INCOME, BANK_STATEMENTS));

  /** Paula Slow: the agency never answers, so the risk team rates her manually. */
  static final Applicant PAULA_SLOW = new Applicant("C-100005", new BigDecimal("25000.00"), List.of(IDENTITY, INCOME, BANK_STATEMENTS));

  /** Mark Medium: score 520, so 20,000.00 EUR is a HIGH risk. */
  static final Applicant MARK_MEDIUM = new Applicant("C-100007", new BigDecimal("20000.00"), List.of(IDENTITY, INCOME, BANK_STATEMENTS));

  /** Jane Roe asks for 150,000.00 EUR: very large, needs partner banks and a collateral document. */
  static final Applicant JANE_ROE_VERY_LARGE =
      new Applicant("C-100001", new BigDecimal("150000.00"), List.of(IDENTITY, INCOME, BANK_STATEMENTS, COLLATERAL));

}
