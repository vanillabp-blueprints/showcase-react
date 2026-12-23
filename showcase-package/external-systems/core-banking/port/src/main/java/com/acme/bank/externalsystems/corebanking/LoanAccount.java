package com.acme.bank.externalsystems.corebanking;

import java.time.OffsetDateTime;

/**
 * The loan account core banking opened for a loan request.
 *
 * @param loanAccountNumber The number of the loan account, for example {@code LA-0004471182}.
 * @param loanRequestNumber The loan request it was opened for.
 * @param paidOutAt         When the money was paid out.
 */
public record LoanAccount(
    String loanAccountNumber,
    String loanRequestNumber,
    OffsetDateTime paidOutAt) {
}
