package com.acme.bank.loanapproval.model.usertask;

/**
 * The form of the user task "Rate customer manually": the score the risk analyst found another
 * way and where it comes from. Both are empty in a draft which does not have them yet.
 *
 * @param score  The score from 0 to 1000.
 * @param source Free text, for example "second agency, report of 19 Nov".
 */
public record RateManuallyTaskData(
    Integer score,
    String source) implements TaskData {

  /**
   * What the form holds when the task opens: nothing entered.
   *
   * @return The empty form.
   */
  public static RateManuallyTaskData empty() {

    return new RateManuallyTaskData(null, null);

  }

}
