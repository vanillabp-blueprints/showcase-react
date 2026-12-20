package com.acme.bank.loanapproval.model.usertask;

/**
 * The form of the user task "Check contract". Both checkboxes must be set before the clerk can
 * complete the task.
 *
 * @param signatureMatches The signature matches the identity document.
 * @param allPagesSigned   All pages of the contract are signed.
 */
public record CheckContractTaskData(
    boolean signatureMatches,
    boolean allPagesSigned) implements TaskData {

  /**
   * What the form holds when the task opens: nothing checked.
   *
   * @return The empty form.
   */
  public static CheckContractTaskData empty() {

    return new CheckContractTaskData(false, false);

  }

}
