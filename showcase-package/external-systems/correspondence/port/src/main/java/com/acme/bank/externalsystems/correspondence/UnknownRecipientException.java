package com.acme.bank.externalsystems.correspondence;

/**
 * The correspondence service does not know the recipient of a letter. Sending it again does not
 * help, so this is no reason to retry.
 */
public class UnknownRecipientException extends RuntimeException {

  private static final long serialVersionUID = 1L;

  public UnknownRecipientException(
      final Recipient recipient,
      final String reason) {

    super("The correspondence service does not know the " + recipient.kind() + " '" + recipient.id() + "': " + reason);

  }

}
