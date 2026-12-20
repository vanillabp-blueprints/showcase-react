package com.acme.bank.loanapproval;

import java.util.ArrayList;
import java.util.List;

import com.acme.bank.loanapproval.LoanRequestRefusedException.Problem;
import com.acme.bank.loanapproval.model.CheckDecision;
import com.acme.bank.loanapproval.model.RejectionReason;

/**
 * What the bank accepts in the form "Check document" when a clerk completes it: a decision, a
 * reason for a rejection, and a note which the reason "Other" needs.
 */
final class CheckDocumentRules {

  static final int LONGEST_NOTE = 500;

  private CheckDocumentRules() {
  }

  /**
   * Finds everything wrong in the form.
   *
   * @param entry What the clerk entered.
   * @return One problem per wrong field. Empty if the form is fine.
   */
  static List<Problem> problemsOf(
      final CheckDocumentEntry entry) {

    final var problems = new ArrayList<Problem>();
    if (entry.decision() == null) {
      problems.add(new Problem("decision", "MISSING"));
    }
    if ((entry.decision() == CheckDecision.REJECT) && (entry.reason() == null)) {
      problems.add(new Problem("reason", "MISSING"));
    }
    final var noteIsNeeded = (entry.decision() == CheckDecision.REJECT) && (entry.reason() == RejectionReason.OTHER);
    if (noteIsNeeded && ((entry.note() == null) || entry.note().isBlank())) {
      problems.add(new Problem("note", "MISSING"));
    } else if ((entry.note() != null) && (entry.note().length() > LONGEST_NOTE)) {
      problems.add(new Problem("note", "TOO_LONG"));
    }
    return problems;

  }

}
