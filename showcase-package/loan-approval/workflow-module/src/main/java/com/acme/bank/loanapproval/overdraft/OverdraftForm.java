package com.acme.bank.loanapproval.overdraft;

import java.math.BigDecimal;

/**
 * What an advisor typed into the form "Request an overdraft".
 *
 * @param requestedBy    The user name of the advisor.
 * @param customerNumber The number of the customer.
 * @param currentAccount The IBAN of the current account the limit is for.
 * @param requestedLimit The limit in EUR the customer asks for.
 */
public record OverdraftForm(
    String requestedBy,
    String customerNumber,
    String currentAccount,
    BigDecimal requestedLimit) {
}
