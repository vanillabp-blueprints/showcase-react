package com.acme.bank.loanapproval.model;

/** Why the bank rejects a loan request. The name is the reason the letter of rejection carries. */
public enum LoanRejectionReason {

  /** The score of the credit check is too low: the decision table gave the class {@code REJECT}. */
  CREDIT_SCORE_TOO_LOW,

  /** The approver rejected the loan. */
  NOT_APPROVED,

  /** No partner bank made a valid offer for the share of a very large loan. */
  NO_PARTNER_BANK

}
