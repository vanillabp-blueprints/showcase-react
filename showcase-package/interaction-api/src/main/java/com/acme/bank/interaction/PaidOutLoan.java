package com.acme.bank.interaction;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * A loan which has been paid out, as {@code loan-approval} tells {@code loan-maintenance}.
 *
 * @param loanAccountNumber The number of the loan account core banking opened. It identifies the loan.
 * @param loanRequestNumber The number of the loan request the loan came from.
 * @param customerNumber    The number of the customer.
 * @param customerName      The full name of the customer.
 * @param amount            The amount in EUR.
 * @param termMonths        The term in months.
 * @param payoutDate        The day the loan was paid out.
 * @param score             The credit score at the time of the loan request, from 0 to 1000.
 */
public record PaidOutLoan(
    String loanAccountNumber,
    String loanRequestNumber,
    String customerNumber,
    String customerName,
    BigDecimal amount,
    int termMonths,
    LocalDate payoutDate,
    int score) {
}
