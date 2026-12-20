package com.acme.bank.loanapproval.creditcheck;

/**
 * What the risk analyst entered in the form "Rate customer manually", not yet checked.
 *
 * @param score  The score, empty if nothing was entered.
 * @param source Where the score comes from, empty if nothing was entered.
 */
public record RateManuallyEntry(
    Integer score,
    String source) {
}
