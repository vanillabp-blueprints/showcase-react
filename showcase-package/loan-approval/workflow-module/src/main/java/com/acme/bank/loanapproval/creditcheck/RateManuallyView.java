package com.acme.bank.loanapproval.creditcheck;

import java.time.OffsetDateTime;

/**
 * What the form "Rate customer manually" shows: the case data to read and the draft.
 *
 * @param creditCheckNumber The number of the credit check.
 * @param customerName      First and last name of the customer.
 * @param askedBy           The kind of case which asked for the credit check.
 * @param askingCaseNumber  The number of the case which asked.
 * @param agencyAskedAt     When the bank asked the credit agency.
 * @param score             The draft of the score.
 * @param source            The draft of the source.
 * @param readOnly True if the task is done or the user only reads it: the form shows everything and no buttons.
 */
public record RateManuallyView(
    String creditCheckNumber,
    String customerName,
    Asker askedBy,
    String askingCaseNumber,
    OffsetDateTime agencyAskedAt,
    Integer score,
    String source,
    boolean readOnly) {
}
