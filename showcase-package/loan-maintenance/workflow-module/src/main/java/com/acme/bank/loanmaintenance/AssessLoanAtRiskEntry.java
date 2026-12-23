package com.acme.bank.loanmaintenance;

import com.acme.bank.loanmaintenance.model.LoanDecision;

/**
 * What a risk analyst entered in the form "Assess loan at risk". Every entry may be missing: a draft
 * keeps what there is, and completing the task names what is wrong.
 *
 * @param decision What the analyst decided.
 * @param comment  What the analyst wrote.
 */
public record AssessLoanAtRiskEntry(
    LoanDecision decision,
    String comment) {
}
