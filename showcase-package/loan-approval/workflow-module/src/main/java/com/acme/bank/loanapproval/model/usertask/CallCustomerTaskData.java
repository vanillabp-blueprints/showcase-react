package com.acme.bank.loanapproval.model.usertask;

import java.time.OffsetDateTime;

/**
 * The form of the user task "Call customer".
 *
 * @param attempts            How often the advisor called without reaching the customer.
 * @param creditCheckConsent  Whether the customer agrees to the credit check. The checkbox of the
 *                            form, saved as a draft until the advisor completes the task.
 * @param callAgainAt         The follow-up date of the task: until then the cockpit leaves it out
 *                            of the list of open tasks. Empty until a call did not reach the customer.
 */
public record CallCustomerTaskData(
    int attempts,
    boolean creditCheckConsent,
    OffsetDateTime callAgainAt) implements TaskData {

  /**
   * What the form holds when the task opens: nobody called yet and nobody agreed.
   *
   * @return The empty form.
   */
  public static CallCustomerTaskData empty() {

    return new CallCustomerTaskData(0, false, null);

  }

  /**
   * The form with another state of the checkbox.
   *
   * @param agrees Whether the customer agrees to the credit check.
   * @return The same form with the checkbox set.
   */
  public CallCustomerTaskData consentGiven(
      final boolean agrees) {

    return new CallCustomerTaskData(attempts, agrees, callAgainAt);

  }

  /**
   * One more call which did not reach the customer. The task stays open and comes back later.
   *
   * @param nextCall When the task comes back into the list of open tasks.
   * @return The form with one more attempt and the new follow-up date.
   */
  public CallCustomerTaskData notReached(
      final OffsetDateTime nextCall) {

    return new CallCustomerTaskData(attempts + 1, creditCheckConsent, nextCall);

  }

}
