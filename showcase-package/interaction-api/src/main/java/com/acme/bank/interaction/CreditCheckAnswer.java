package com.acme.bank.interaction;

/**
 * What {@code loan-approval} tells {@code loan-maintenance} when the credit check it asked for is
 * finished: the question again, and the score.
 *
 * @param caseNumber        The number of the case which asked.
 * @param loanAccountNumber The loan account the credit check was for.
 * @param customerNumber    The number of the customer.
 * @param score             The credit score from 0 to 1000.
 */
public record CreditCheckAnswer(
    String caseNumber,
    String loanAccountNumber,
    String customerNumber,
    int score) {
}
