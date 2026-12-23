package com.acme.bank.loanapproval;

import java.math.BigDecimal;
import java.util.List;

import com.acme.bank.loanapproval.model.DocumentHandedIn;

/**
 * What an advisor typed into the form "Request a loan".
 *
 * @param requestedBy    The user name of the advisor.
 * @param customerNumber The number of the customer.
 * @param amount         The amount in EUR.
 * @param termMonths     The term in months.
 * @param purpose        What the customer wants the money for.
 * @param documents      The documents the customer handed in.
 */
public record LoanRequestForm(
    String requestedBy,
    String customerNumber,
    BigDecimal amount,
    Integer termMonths,
    String purpose,
    List<DocumentHandedIn> documents) {
}
