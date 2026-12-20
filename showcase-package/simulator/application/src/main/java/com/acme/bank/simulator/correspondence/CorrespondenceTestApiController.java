package com.acme.bank.simulator.correspondence;

import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.acme.bank.externalsystems.correspondence.api.server.model.LetterRequestAttachmentsInner;
import com.acme.bank.simulator.testapi.server.CorrespondenceApi;
import com.acme.bank.simulator.testapi.server.model.LetterRecord;

/**
 * The part of the test API which tells which letters the simulated correspondence service took.
 * The paths and the parameters come from {@link CorrespondenceApi}, generated from
 * {@code simulator/api/simulator-test-api.yaml}.
 */
@RestController
public class CorrespondenceTestApiController implements CorrespondenceApi {

  @Autowired
  private SentLetters letters;

  @Override
  public ResponseEntity<LetterRecord> letter(
      final String reference) {

    final var letter = letters
        .letter(reference)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
            "The service never took a letter with the reference " + reference + "."));
    final var request = letter.request;
    final List<String> attachmentNames = request
        .attachments()
        .stream()
        .map(LetterRequestAttachmentsInner::name)
        .toList();
    return ResponseEntity.ok(new LetterRecord(
        letter.reference,
        letter.letterId,
        request.template().getValue(),
        request.recipient().kind().getValue(),
        request.recipient().id(),
        request.language().getValue(),
        request.data(),
        attachmentNames,
        letter.requestsReceived.get(),
        letter.timesSent.get(),
        letter.sequenceNumber));

  }

}
