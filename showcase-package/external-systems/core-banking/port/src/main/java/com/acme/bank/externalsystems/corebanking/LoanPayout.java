package com.acme.bank.externalsystems.corebanking;

import java.math.BigDecimal;

/**
 * What core banking needs to open a loan account and to pay the loan out.
 *
 * @param loanRequestNumber   The number of the loan request. Core banking opens one loan account per number.
 * @param customerNumber      The customer who gets the money.
 * @param amount              The amount in EUR.
 * @param termMonths          The term in months.
 * @param interestRatePercent The yearly interest rate in percent.
 * @param monthlyInstalment   The monthly instalment in EUR.
 * @param payoutIban          The current account of the customer the money goes to.
 * @param partnerBankId       The partner bank which takes half of the loan, or {@code null}.
 */
public record LoanPayout(
    String loanRequestNumber,
    String customerNumber,
    BigDecimal amount,
    int termMonths,
    BigDecimal interestRatePercent,
    BigDecimal monthlyInstalment,
    String payoutIban,
    String partnerBankId) {
}
