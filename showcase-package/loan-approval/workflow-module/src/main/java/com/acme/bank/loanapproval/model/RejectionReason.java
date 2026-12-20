package com.acme.bank.loanapproval.model;

/** Why a clerk rejects a document. */
public enum RejectionReason {

  UNREADABLE,
  EXPIRED,
  WRONG_PERSON,
  INCOMPLETE,
  OTHER

}
