package com.acme.bank.loanapproval;

import com.acme.bank.loanapproval.model.Recommendation;

/**
 * What the risk analyst entered in the form of "Assess risk". A field which was not sent is empty.
 *
 * @param recommendation What the analyst recommends.
 * @param collateral     What secures the loan.
 * @param comment        Why the analyst recommends it.
 */
public record AssessRiskEntry(
    Recommendation recommendation,
    String collateral,
    String comment) {
}
