package com.acme.bank.loanapproval;

import java.math.BigDecimal;

import com.acme.bank.loanapproval.model.CheckDecision;
import com.acme.bank.loanapproval.model.DocumentType;
import com.acme.bank.loanapproval.model.RejectionReason;

/**
 * What the form of "Check document" shows: the case data the clerk needs, read only, and the
 * draft of the fields.
 *
 * @param loanRequestNumber The number of the loan request.
 * @param customerName      First and last name of the customer.
 * @param documentType      The kind of the document.
 * @param archiveReference  The reference number in the document archive.
 * @param amount            The amount of the loan in EUR.
 * @param decision          The draft of the decision, empty if none.
 * @param reason            The draft of the reason.
 * @param note              The draft of the note.
 * @param readOnly True if the task is done or the user only reads it: the form shows everything and no buttons.
 */
public record CheckDocumentView(
    String loanRequestNumber,
    String customerName,
    DocumentType documentType,
    String archiveReference,
    BigDecimal amount,
    CheckDecision decision,
    RejectionReason reason,
    String note,
    boolean readOnly) {
}
