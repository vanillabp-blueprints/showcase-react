package com.acme.bank.loanapproval.creditcheck;

/**
 * What the case page shows about a credit check.
 *
 * @param creditCheckNumber The number of the credit check.
 * @param customerName      First and last name of the customer.
 * @param customerNumber    The number of the customer in core banking.
 * @param askedBy           The kind of case which asked.
 * @param askingCaseNumber  The number of the case which asked.
 * @param status            Where the credit check stands.
 * @param agencyReference   The reference of the agency, empty until the agency was asked.
 * @param score             The score, empty until it is known.
 * @param scoreSource       Where the score comes from, empty until it is known.
 * @param ratedBy           The risk analyst who entered the score, empty if the agency gave it.
 */
public record CreditCheckView(
    String creditCheckNumber,
    String customerName,
    String customerNumber,
    Asker askedBy,
    String askingCaseNumber,
    CreditCheckStatus status,
    String agencyReference,
    Integer score,
    ScoreSource scoreSource,
    String ratedBy) {
}
