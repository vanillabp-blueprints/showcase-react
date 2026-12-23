package com.acme.bank.loanapproval;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * What the form of "Check contract" shows: the case data to read, and the draft of the two
 * checkboxes.
 *
 * @param loanRequestNumber  The number of the loan request.
 * @param customerName       First and last name of the customer.
 * @param amount             The amount in EUR.
 * @param termMonths         The term in months.
 * @param interestRatePercent The yearly rate of the offer in percent.
 * @param monthlyInstalment  The monthly instalment in EUR.
 * @param partnerBankId      The partner bank of the loan, empty if there is none.
 * @param signingDate        The day the customer signed.
 * @param signatureMatches   The draft of the checkbox "Signature matches the identity document".
 * @param allPagesSigned     The draft of the checkbox "All pages are signed".
 * @param readOnly True if the task is done or the user only reads it: the form shows everything and no buttons.
 */
public record CheckContractView(
    String loanRequestNumber,
    String customerName,
    BigDecimal amount,
    int termMonths,
    BigDecimal interestRatePercent,
    BigDecimal monthlyInstalment,
    String partnerBankId,
    LocalDate signingDate,
    boolean signatureMatches,
    boolean allPagesSigned,
    boolean readOnly) {
}
