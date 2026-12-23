package com.acme.bank.loanapproval;

/** An action on a whole loan request which the case page offers to some users. */
public enum CaseAction {

  /** A team lead hands the loan request to another advisor. */
  CHANGE_ADVISOR,

  /** An advisor or the back office registers the documents the customer handed in after the request for them. */
  REGISTER_MISSING_DOCUMENTS,

  /** An advisor or team lead withdraws the loan request for the customer. */
  WITHDRAW_LOAN_REQUEST

}
