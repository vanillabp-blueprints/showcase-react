package com.acme.bank.loanapproval.model;

/**
 * What the risk analyst recommends to the approver after the assessment of the risk.
 */
public enum Recommendation {

  /** The loan should be granted. */
  APPROVE,

  /** The loan should be refused. */
  REJECT

}
