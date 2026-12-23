package com.acme.bank.loanapproval.model;

/**
 * What the approver decides in the task "Approve loan".
 */
public enum ApprovalDecision {

  /** The loan is granted and the loan request goes on. */
  APPROVE,

  /** The loan is refused: the customer gets the letter of rejection. */
  REJECT

}
