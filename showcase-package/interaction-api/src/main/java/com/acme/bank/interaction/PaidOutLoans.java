package com.acme.bank.interaction;

/**
 * What {@code loan-maintenance} offers {@code loan-approval}: a place to tell it about a loan
 * which has been paid out. The asking module calls it from a step of its own process and expects
 * nothing back, so no model of either module knows the other module.
 *
 * <p>
 * Only this interface and its record cross the border between the two modules. An aggregate,
 * a process model or a task handler never does.
 * </p>
 */
public interface PaidOutLoans {

  /**
   * Tells the maintenance of the loan portfolio about a loan which has been paid out. Telling it
   * again about the same loan account changes nothing, because the step which tells may run twice.
   *
   * @param loan The paid-out loan.
   */
  void register(
      PaidOutLoan loan);

}
