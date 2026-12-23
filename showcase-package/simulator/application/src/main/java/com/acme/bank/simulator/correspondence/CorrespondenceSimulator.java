package com.acme.bank.simulator.correspondence;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.acme.bank.externalsystems.correspondence.api.server.DefaultApi;
import com.acme.bank.externalsystems.correspondence.api.server.model.Letter;
import com.acme.bank.externalsystems.correspondence.api.server.model.LetterRequest;

/**
 * The simulated correspondence service. It answers like the real one: 202 and the id of the
 * letter when it takes a letter, 200 and the first id when the same reference comes again, 404
 * for a recipient it does not know and 400 for data a template needs and does not get.
 *
 * <p>
 * The interface comes from {@link DefaultApi}, generated from {@code correspondence.yaml}. What
 * the service has taken is in {@link SentLetters}.
 * </p>
 */
@RestController
public class CorrespondenceSimulator implements DefaultApi {

  @Autowired
  private SentLetters letters;

  @Override
  public ResponseEntity<Letter> sendLetter(
      final LetterRequest letterRequest) {

    try {
      final var accepted = letters.accept(letterRequest);
      return ResponseEntity
          .status(accepted.isNew()
              ? HttpStatus.ACCEPTED
              : HttpStatus.OK)
          .body(new Letter(accepted.letter().letterId, accepted.letter().reference));
    } catch (SentLetters.UnknownRecipient unknown) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, unknown.getMessage());
    } catch (SentLetters.InvalidLetter invalid) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, invalid.getMessage());
    }

  }

}
