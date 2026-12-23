package com.acme.bank.loanapproval.model;

/**
 * Where a loan request stands, in the words people see in the case list and on the case page.
 * The statuses come with the steps of the process which set them.
 */
public enum LoanRequestStatus {

  /** The advisor has to call the customer. */
  REQUESTED("Requested", "Angefragt"),

  /** The back office checks the documents. */
  CHECKING_DOCUMENTS("Checking documents", "Dokumente werden geprüft"),

  /** The bank asked the customer for missing or rejected documents and waits for them. */
  WAITING_FOR_DOCUMENTS("Waiting for documents", "Warten auf Unterlagen"),

  /** The loan request waits for the score of its credit check. */
  CREDIT_CHECK("Credit check", "Bonitätsprüfung"),

  /** The risk team assesses the risk of a loan of the class medium or high. */
  RISK_ASSESSMENT("Risk assessment", "Risikobewertung"),

  /** The task "Approve loan" is open: an approver decides. */
  WAITING_FOR_APPROVAL("Waiting for approval", "Warten auf Genehmigung"),

  /** The partner banks were asked for a share of a very large loan, and the loan request waits for their answers. */
  WAITING_FOR_PARTNER_BANKS("Waiting for partner banks", "Warten auf Partnerbanken"),

  /** The loan request waits for the next publication of the interest rates by treasury. */
  WAITING_FOR_INTEREST_RATES("Waiting for interest rates", "Warten auf Zinssätze"),

  /** The contract is with the customer, who has not answered yet. */
  WAITING_FOR_SIGNATURE("Waiting for signature", "Warten auf Unterschrift"),

  /** The customer signed, and the back office checks the signed contract. */
  CHECKING_CONTRACT("Checking contract", "Vertrag wird geprüft"),

  /** The contract is checked and sent. The customer may still withdraw. */
  WITHDRAWAL_PERIOD("Withdrawal period", "Widerrufsfrist"),

  /** The withdrawal period is over, and the loan waits for the next payout run. */
  WAITING_FOR_PAYOUT("Waiting for payout", "Warten auf Auszahlung"),

  /** The loan is paid out and in the register of the portfolio. The case has ended. */
  PAID_OUT("Paid out", "Ausgezahlt"),

  /** The customer did not hand in the missing documents in time. The case has ended. */
  INCOMPLETE("Incomplete", "Unvollständig"),

  /** The bank rejected the loan request and told the customer in a letter. The case has ended. */
  REJECTED("Rejected", "Abgelehnt"),

  /** The customer declined to sign the contract. The case has ended. */
  CUSTOMER_DECLINED("Customer declined", "Kunde hat abgelehnt"),

  /** The customer did not answer before the offer expired, the envelope is voided and the customer got a letter. The case has ended. */
  OFFER_EXPIRED("Offer expired", "Angebot abgelaufen"),

  /** The customer withdrew the loan request before the payout. The case has ended. */
  WITHDRAWN("Withdrawn", "Zurückgezogen");

  private final String english;

  private final String german;

  LoanRequestStatus(
      final String english,
      final String german) {

    this.english = english;
    this.german = german;

  }

  /**
   * The status in English, the default language.
   *
   * @return The text.
   */
  public String english() {

    return english;

  }

  /**
   * The status in German.
   *
   * @return The text.
   */
  public String german() {

    return german;

  }

}
