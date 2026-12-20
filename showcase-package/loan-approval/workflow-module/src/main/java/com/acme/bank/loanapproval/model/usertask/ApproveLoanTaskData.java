package com.acme.bank.loanapproval.model.usertask;

import com.acme.bank.loanapproval.model.ApprovalDecision;

/**
 * The form of the user task "Approve loan": the decision of the approver and the reason. Each is
 * empty in a draft which does not have it yet.
 *
 * @param decision What the approver decided.
 * @param reason   Why, free text. Required for a rejection.
 */
public record ApproveLoanTaskData(
    ApprovalDecision decision,
    String reason) implements TaskData {

  /**
   * What the form holds when the task opens: nothing entered.
   *
   * @return The empty form.
   */
  public static ApproveLoanTaskData empty() {

    return new ApproveLoanTaskData(null, null);

  }

}
