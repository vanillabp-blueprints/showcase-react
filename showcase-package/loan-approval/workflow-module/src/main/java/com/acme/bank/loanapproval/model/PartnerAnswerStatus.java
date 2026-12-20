package com.acme.bank.loanapproval.model;

/** What a partner bank has done with the request for a share of a very large loan. */
public enum PartnerAnswerStatus {

  /** The partner bank was asked and has not answered yet. */
  ASKED,

  /** The partner bank offered to take a share. The offer may still be too small a share or valid too short. */
  OFFERED,

  /** The partner bank refused. */
  REFUSED,

  /** The partner bank did not answer before the deadline. A later answer is refused and does not count. */
  MISSING

}
