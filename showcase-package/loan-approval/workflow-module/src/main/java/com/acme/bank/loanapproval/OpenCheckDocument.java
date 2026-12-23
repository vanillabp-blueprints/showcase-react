package com.acme.bank.loanapproval;

import com.acme.bank.loanapproval.model.DocumentType;

/**
 * An open user task "Check document": the id the BPMS gave it and the document it is about.
 *
 * @param taskId           The id of the user task.
 * @param documentType     The kind of the document.
 * @param archiveReference The reference number in the document archive.
 */
public record OpenCheckDocument(
    String taskId,
    DocumentType documentType,
    String archiveReference) {
}
