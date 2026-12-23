package com.acme.bank.loanapproval.creditcheck;

import com.acme.bank.externalsystems.creditrating.Inquiry.Person;

/**
 * What a case hands over when it asks for a credit check: who asks, for which case, and about
 * whom. The credit check knows nothing else about the case.
 *
 * @param askedBy          The kind of case which asks.
 * @param askingCaseNumber The number of the case which asks.
 * @param askingCaseItem   The part of the asking case the credit check is for, for example the loan account of
 *                         a portfolio review, which asks for one credit check per loan. Empty otherwise.
 * @param customer         The customer the score is about.
 * @param requestedBy      The user who caused the request, or {@code system}.
 */
public record CreditCheckRequest(
    Asker askedBy,
    String askingCaseNumber,
    String askingCaseItem,
    Person customer,
    String requestedBy) {

  /**
   * A request of a case which asks for one credit check only.
   *
   * @param askedBy          The kind of case which asks.
   * @param askingCaseNumber The number of the case which asks.
   * @param customer         The customer the score is about.
   * @param requestedBy      The user who caused the request, or {@code system}.
   */
  public CreditCheckRequest(
      final Asker askedBy,
      final String askingCaseNumber,
      final Person customer,
      final String requestedBy) {

    this(askedBy, askingCaseNumber, null, customer, requestedBy);

  }

}
