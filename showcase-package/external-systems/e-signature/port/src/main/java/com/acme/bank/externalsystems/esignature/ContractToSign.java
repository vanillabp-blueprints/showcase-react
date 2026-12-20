package com.acme.bank.externalsystems.esignature;

import java.time.OffsetDateTime;

/**
 * A contract the bank hands to the e-signature service.
 *
 * @param documentReference The bank's reference of the contract, which the events name again.
 * @param title             The title the signer sees.
 * @param pdf               The contract as a PDF.
 * @param signer            Who signs.
 * @param expiresAt         After this moment the signer can no longer sign.
 */
public record ContractToSign(
    String documentReference,
    String title,
    byte[] pdf,
    Signer signer,
    OffsetDateTime expiresAt) {

  /**
   * The person who signs.
   *
   * @param name     The full name.
   * @param email    The e-mail address the service sends the contract to.
   * @param language The language of the mail, {@code en} or {@code de}.
   */
  public record Signer(
      String name,
      String email,
      String language) {
  }

}
