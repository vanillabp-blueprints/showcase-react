package com.acme.bank.externalsystems.correspondence;

/**
 * The correspondence, as the workflow modules see it: every letter and e-mail of the bank, to a
 * customer, to a partner bank or to a mailbox inside the bank.
 *
 * <p>
 * The interface is named after the role the system plays, not after the product which plays
 * it. A workflow module knows this interface and nothing else. Which system answers, and how the
 * application talks to it, is decided by the adapter on the classpath. The module names the
 * template and gives the data. Wording and layout belong to the correspondence service.
 * </p>
 */
public interface Correspondence {

  /**
   * Sends a letter or e-mail. A second call with the same reference sends nothing again: the
   * correspondence service gives the id of the letter of the first call.
   *
   * @param letter What to send, to whom.
   * @return The id the correspondence service gave the letter.
   * @throws UnknownRecipientException If the correspondence service does not know the recipient.
   * @throws IllegalArgumentException  If the service refuses the letter, for example because data
   *                                   its template needs is missing. The message is the reason it gave.
   */
  String send(
      Letter letter);

}
