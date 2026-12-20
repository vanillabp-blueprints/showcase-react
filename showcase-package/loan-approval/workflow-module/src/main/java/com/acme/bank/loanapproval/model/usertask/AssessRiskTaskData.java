package com.acme.bank.loanapproval.model.usertask;

import com.acme.bank.loanapproval.model.Recommendation;

/**
 * The form of the user task "Assess risk": the recommendation, the collateral and the comment of
 * the risk analyst. Each is empty in a draft which does not have it yet.
 *
 * @param recommendation What the analyst recommends.
 * @param collateral     What secures the loan, free text. Required for the risk class HIGH.
 * @param comment        Why the analyst recommends it, free text.
 */
public record AssessRiskTaskData(
    Recommendation recommendation,
    String collateral,
    String comment) implements TaskData {

  /**
   * What the form holds when the task opens: nothing entered.
   *
   * @return The empty form.
   */
  public static AssessRiskTaskData empty() {

    return new AssessRiskTaskData(null, null, null);

  }

}
