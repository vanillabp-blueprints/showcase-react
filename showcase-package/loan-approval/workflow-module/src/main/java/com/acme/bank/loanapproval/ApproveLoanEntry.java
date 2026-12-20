package com.acme.bank.loanapproval;

import com.acme.bank.loanapproval.model.ApprovalDecision;

/**
 * What the approver entered in the form of "Approve loan". A field which was not sent is empty.
 *
 * @param decision What the approver decides.
 * @param reason   Why. Required for a rejection.
 */
public record ApproveLoanEntry(
    ApprovalDecision decision,
    String reason) {
}
