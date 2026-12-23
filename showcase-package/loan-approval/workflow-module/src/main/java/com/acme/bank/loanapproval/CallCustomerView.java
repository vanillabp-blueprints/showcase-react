package com.acme.bank.loanapproval;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * What the form of "Call customer" shows: the case data the advisor needs for the call, read only,
 * and the draft of the checkbox.
 *
 * @param loanRequestNumber         The number of the loan request.
 * @param customerName              First and last name of the customer.
 * @param customerPhone             The phone number to call.
 * @param customerPreferredLanguage {@code en} or {@code de}.
 * @param amount                    The amount in EUR.
 * @param termMonths                The term in months.
 * @param purpose                   What the customer wants the money for.
 * @param promisedAnswerDate        By when the bank promised an answer.
 * @param attempts                  How often the advisor called without reaching the customer.
 * @param creditCheckConsent        The draft of the checkbox.
 * @param followUpDate              When the task comes back into the list of open tasks, empty until a call
 *                                  did not reach the customer.
 * @param readOnly True if the task is done or the user only reads it: the form shows everything and no buttons.
 */
public record CallCustomerView(
    String loanRequestNumber,
    String customerName,
    String customerPhone,
    String customerPreferredLanguage,
    BigDecimal amount,
    int termMonths,
    String purpose,
    LocalDate promisedAnswerDate,
    int attempts,
    boolean creditCheckConsent,
    OffsetDateTime followUpDate,
    boolean readOnly) {
}
