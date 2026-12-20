package com.acme.bank.loanapproval.model.usertask;

import com.acme.bank.loanapproval.model.CheckDecision;
import com.acme.bank.loanapproval.model.DocumentType;
import com.acme.bank.loanapproval.model.RejectionReason;

/**
 * The form of the user task "Check document", one per document.
 *
 * <p>
 * The decision stays here until the last check of the round is complete. The documents of the
 * loan request are written then, by one transaction, because the checks are completed at the
 * same time by different clerks.
 * </p>
 *
 * @param archiveReference The document this task is about, as the archive names it.
 * @param documentType     The kind of the document.
 * @param decision         The draft or the result, empty if the clerk decided nothing yet.
 * @param reason           Why the clerk rejects the document.
 * @param note             What the clerk wrote to the reason.
 */
public record CheckDocumentTaskData(
    String archiveReference,
    DocumentType documentType,
    CheckDecision decision,
    RejectionReason reason,
    String note) implements TaskData {

  /**
   * What the form holds when the task opens: nothing decided.
   *
   * @param archiveReference The document the task is about.
   * @param documentType     The kind of the document.
   * @return The empty form.
   */
  public static CheckDocumentTaskData empty(
      final String archiveReference,
      final DocumentType documentType) {

    return new CheckDocumentTaskData(archiveReference, documentType, null, null, null);

  }

  /**
   * The form with what the clerk entered.
   *
   * @param newDecision The decision.
   * @param newReason   The reason.
   * @param newNote     The note.
   * @return The same document with another entry.
   */
  public CheckDocumentTaskData decided(
      final CheckDecision newDecision,
      final RejectionReason newReason,
      final String newNote) {

    return new CheckDocumentTaskData(archiveReference, documentType, newDecision, newReason, newNote);

  }

}
