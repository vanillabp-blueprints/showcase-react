package com.acme.bank.loanapproval.creditcheck;

/** Where the score of a credit check comes from. */
public enum ScoreSource {

  /** The credit agency answered in time. */
  AGENCY,

  /** The agency did not answer, and a risk analyst entered the score. */
  MANUAL

}
