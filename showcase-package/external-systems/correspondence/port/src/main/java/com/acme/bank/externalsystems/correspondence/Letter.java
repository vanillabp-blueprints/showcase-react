package com.acme.bank.externalsystems.correspondence;

import java.util.List;
import java.util.Map;

/**
 * A letter or e-mail the bank sends from a template.
 *
 * @param reference   A reference unique per letter, for example {@code LR-2026-000123-LOAN_REJECTED}.
 *                    It makes sure each letter is sent once.
 * @param template    Which template the correspondence service fills.
 * @param recipient   Who gets it.
 * @param language    The language of the letter, {@code en} or {@code de}.
 * @param data        The values the template needs.
 * @param attachments Files which go with the letter, may be empty.
 */
public record Letter(
    String reference,
    Template template,
    Recipient recipient,
    String language,
    Map<String, Object> data,
    List<Attachment> attachments) {

  /**
   * A file which goes with a letter.
   *
   * @param name        The file name.
   * @param contentType The media type, for example {@code application/pdf}.
   * @param content     The bytes of the file.
   */
  public record Attachment(
      String name,
      String contentType,
      byte[] content) {
  }

}
