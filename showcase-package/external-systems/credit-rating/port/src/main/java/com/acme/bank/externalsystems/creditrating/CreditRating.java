package com.acme.bank.externalsystems.creditrating;

/**
 * The credit rating, as the workflow modules see it: the credit score of a customer, which the credit agency reports later.
 *
 * <p>
 * The interface is named after the role the system plays, not after the product which plays
 * it. A workflow module knows this interface and nothing else. Which system answers, and how the
 * application talks to it, is decided by the adapter on the classpath. The answer does not come
 * back from a call here. It comes later, and the module takes it through {@link CreditAnswers}.
 * </p>
 */
public interface CreditRating {

  /**
   * Asks the agency for a credit report. The agency answers later. Asking again with the same
   * reference is not a new inquiry: the agency gives the reference of the first one.
   *
   * @param inquiry Who asks, why, and about whom.
   * @return The reference the agency gave the inquiry.
   */
  String ask(
      Inquiry inquiry);

}
