package com.acme.bank.externalsystems.correspondence.rest;

import java.util.Base64;

import org.springframework.web.client.HttpClientErrorException;

import com.acme.bank.externalsystems.correspondence.Correspondence;
import com.acme.bank.externalsystems.correspondence.Letter;
import com.acme.bank.externalsystems.correspondence.UnknownRecipientException;
import com.acme.bank.externalsystems.correspondence.api.client.CorrespondenceClient;
import com.acme.bank.externalsystems.correspondence.api.client.model.LetterRequest;
import com.acme.bank.externalsystems.correspondence.api.client.model.LetterRequestAttachmentsInner;
import com.acme.bank.externalsystems.correspondence.api.client.model.LetterRequestRecipient;
import com.acme.bank.externalsystems.correspondence.api.client.model.Problem;

/**
 * The correspondence over REST: the port implemented with the generated client. The service
 * answers 202 for a new letter and 200 for a letter it has already, with the same body, so the
 * caller cannot tell them apart and does not need to.
 */
public class CorrespondenceRestAdapter implements Correspondence {

  private final CorrespondenceClient client;

  public CorrespondenceRestAdapter(
      final CorrespondenceClient client) {

    this.client = client;

  }

  /**
   * The generated client, which the operations of the port call.
   *
   * @return The client of the correspondence.
   */
  protected CorrespondenceClient client() {

    return client;

  }

  @Override
  public String send(
      final Letter letter) {

    final var request = new LetterRequest(
        letter.reference(),
        LetterRequest.TemplateEnum.valueOf(letter
            .template()
            .name()),
        new LetterRequestRecipient(
            LetterRequestRecipient.KindEnum.valueOf(letter
                .recipient()
                .kind()
                .name()),
            letter
                .recipient()
                .id()),
        LetterRequest.LanguageEnum.fromValue(letter.language()),
        letter.data(),
        letter
            .attachments()
            .stream()
            .map(attachment -> new LetterRequestAttachmentsInner(
                attachment.name(),
                attachment.contentType(),
                Base64
                    .getEncoder()
                    .encodeToString(attachment.content())))
            .toList());
    try {
      return client
          .sendLetter(request)
          .letterId();
    } catch (HttpClientErrorException.NotFound unknown) {
      throw new UnknownRecipientException(letter.recipient(), detailOf(unknown));
    } catch (HttpClientErrorException.BadRequest refused) {
      throw new IllegalArgumentException(detailOf(refused), refused);
    }

  }

  private static String detailOf(
      final HttpClientErrorException answer) {

    final var problem = answer.getResponseBodyAs(Problem.class);
    return (problem == null) || (problem.detail() == null)
        ? answer.getStatusText()
        : problem.detail();

  }

}
