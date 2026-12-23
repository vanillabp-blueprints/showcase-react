package com.acme.bank.externalsystems.correspondence;

/**
 * Who gets a letter.
 *
 * @param kind What kind of recipient it is.
 * @param id   A customer number, a partner bank id (PB-NORTH, PB-SOUTH, PB-EAST) or a mailbox
 *             (RISK_TEAM, HEAD_OF_LENDING, RISK_MANAGERS).
 */
public record Recipient(
    Kind kind,
    String id) {

  /** The kinds of recipient the correspondence service knows. */
  public enum Kind {

    /** A customer of the bank. The service sends by post or e-mail, as the customer prefers. */
    CUSTOMER,

    /** A partner bank. */
    PARTNER_BANK,

    /** A shared mailbox inside the bank. */
    INTERNAL_MAILBOX

  }

  /**
   * A customer.
   *
   * @param customerNumber The number of the customer.
   * @return The recipient.
   */
  public static Recipient customer(
      final String customerNumber) {

    return new Recipient(Kind.CUSTOMER, customerNumber);

  }

  /**
   * A partner bank.
   *
   * @param partnerBankId The id of the partner bank.
   * @return The recipient.
   */
  public static Recipient partnerBank(
      final String partnerBankId) {

    return new Recipient(Kind.PARTNER_BANK, partnerBankId);

  }

  /**
   * A mailbox inside the bank.
   *
   * @param mailbox The name of the mailbox.
   * @return The recipient.
   */
  public static Recipient internalMailbox(
      final String mailbox) {

    return new Recipient(Kind.INTERNAL_MAILBOX, mailbox);

  }

}
