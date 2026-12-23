package com.acme.bank.interaction;

/**
 * What {@code loan-maintenance} offers {@code loan-approval}: a place to hand over the score of a
 * credit check which it asked for. The credit check calls it when it is finished and expects
 * nothing back, so no model of either module knows the other module.
 */
public interface CreditCheckAnswers {

  /**
   * Hands over the score. The answer may come after the case which asked does not wait for it any
   * more, and it may come twice. The case then does nothing with it.
   *
   * @param answer The question again, and the score.
   */
  void finished(
      CreditCheckAnswer answer);

}
