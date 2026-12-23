package com.acme.bank.interaction;

/**
 * What {@code loan-approval} offers {@code loan-maintenance}: a credit check of a customer, which
 * is a case of its own there. The asking module calls it from a step of its own process and
 * expects nothing back. The score comes later, through {@link CreditCheckAnswers}.
 *
 * <p>
 * Only this interface and its record cross the border between the two modules. An aggregate, a
 * process model or a task handler never does.
 * </p>
 */
public interface CreditChecks {

  /**
   * Asks for a credit check. Asking again with the same case number and loan account asks nothing
   * new, because the step which asks may run twice.
   *
   * @param asked Who asks, for which case and loan, and about whom.
   */
  void request(
      CreditCheckAsked asked);

}
