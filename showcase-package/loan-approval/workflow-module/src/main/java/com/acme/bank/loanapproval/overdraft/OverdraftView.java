package com.acme.bank.loanapproval.overdraft;

import java.math.BigDecimal;

/**
 * What the case page shows about an overdraft request.
 *
 * @param overdraftRequestNumber The number of the overdraft request.
 * @param customerName           First and last name of the customer.
 * @param customerNumber         The number of the customer in core banking.
 * @param currentAccount         The IBAN of the current account the limit is for.
 * @param requestedLimit         The limit in EUR the customer asked for.
 * @param creditScore            The score from 0 to 1000, empty until the credit check reported it.
 * @param grantedLimit           The limit in EUR which is granted, empty until then and for a rejected request.
 * @param status                 Where the overdraft request stands.
 */
public record OverdraftView(
    String overdraftRequestNumber,
    String customerName,
    String customerNumber,
    String currentAccount,
    BigDecimal requestedLimit,
    Integer creditScore,
    BigDecimal grantedLimit,
    OverdraftStatus status) {
}
