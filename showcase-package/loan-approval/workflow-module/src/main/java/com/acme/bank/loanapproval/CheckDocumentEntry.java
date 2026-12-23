package com.acme.bank.loanapproval;

import com.acme.bank.loanapproval.model.CheckDecision;
import com.acme.bank.loanapproval.model.RejectionReason;

/**
 * What a clerk entered into the form of "Check document".
 *
 * @param decision The decision, empty if the clerk chose nothing.
 * @param reason   Why the document is rejected.
 * @param note     What the clerk wrote.
 */
public record CheckDocumentEntry(
    CheckDecision decision,
    RejectionReason reason,
    String note) {
}
