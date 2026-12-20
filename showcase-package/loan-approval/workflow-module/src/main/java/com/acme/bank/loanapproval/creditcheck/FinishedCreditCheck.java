package com.acme.bank.loanapproval.creditcheck;

/**
 * What a credit check hands the case which asked, when it has a score.
 *
 * @param caseNumber        The number of the case which asked.
 * @param caseItem          The part of that case the credit check is for, for example the loan account of a
 *                          portfolio review. Empty when the case asks for one credit check only.
 * @param creditCheckNumber The number of the credit check.
 * @param customerNumber    The number of the customer the score is about.
 * @param score             The credit score from 0 to 1000.
 */
public record FinishedCreditCheck(
    String caseNumber,
    String caseItem,
    String creditCheckNumber,
    String customerNumber,
    int score) {
}
