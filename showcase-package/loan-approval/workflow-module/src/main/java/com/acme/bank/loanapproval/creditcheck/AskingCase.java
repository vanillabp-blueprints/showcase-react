package com.acme.bank.loanapproval.creditcheck;

/**
 * A kind of case which asks for credit checks and waits for the result. The credit check hands
 * the result to the case which asked and does not know how that case goes on. A new kind of case
 * implements this interface and needs no change in the credit check.
 */
public interface AskingCase {

  /**
   * The kind of case this implementation answers.
   *
   * @return The kind.
   */
  Asker asker();

  /**
   * Gives the result to the case which asked. It may come after the case does not wait for it any
   * more, for example because it ended. Then the case does nothing with it. It may come twice,
   * and the second one changes nothing.
   *
   * @param result The score, the credit check and the case it was asked for.
   */
  void creditCheckFinished(
      FinishedCreditCheck result);

}
