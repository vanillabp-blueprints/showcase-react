package com.acme.bank.interaction;

/**
 * What {@code loan-maintenance} tells {@code loan-approval} when it wants a fresh credit check of
 * the customer of a loan: who asks, for which case and loan, and about whom. The credit check does
 * not know what the asking case is about.
 *
 * @param askedBy           The kind of case which asks, for a portfolio review {@link #PORTFOLIO_REVIEW}.
 * @param caseNumber        The number of the case which asks, for example {@code PR-2026-000007}.
 * @param loanAccountNumber The loan account the credit check is for. The answer names it again.
 * @param customerNumber    The number of the customer the score is about.
 */
public record CreditCheckAsked(
    String askedBy,
    String caseNumber,
    String loanAccountNumber,
    String customerNumber) {

  /** The kind of case a portfolio review is. */
  public static final String PORTFOLIO_REVIEW = "PORTFOLIO_REVIEW";

}
