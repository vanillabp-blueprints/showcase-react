package com.acme.bank.simulator.esignature;

import java.nio.charset.StandardCharsets;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.acme.bank.simulator.testapi.server.ESignatureApi;
import com.acme.bank.simulator.testapi.server.model.EnvelopeRecord;

/**
 * The part of the test API which tells what the simulated e-signature service was asked to have
 * signed and makes it answer again. The paths and the parameters come from {@link ESignatureApi},
 * generated from {@code simulator/api/simulator-test-api.yaml}.
 */
@RestController
public class ESignatureTestApiController implements ESignatureApi {

  @Autowired
  private SigningEnvelopes envelopes;

  @Override
  public ResponseEntity<EnvelopeRecord> envelope(
      final String documentReference) {

    final var envelope = envelopeOf(documentReference);
    return ResponseEntity.ok(new EnvelopeRecord(
        envelope.documentReference,
        envelope.envelopeId,
        envelope.title,
        envelope.signerName,
        envelope.signerEmail,
        envelope.language,
        envelope.expiresAt,
        envelope.status,
        new String(envelope.pdf, StandardCharsets.ISO_8859_1),
        envelope.requestsReceived.get(),
        envelope.answersTaken.get(),
        envelope.lastAnswerStatus));

  }

  @Override
  public ResponseEntity<Void> answerEnvelopeAgain(
      final String documentReference) {

    final var envelope = envelopeOf(documentReference);
    if (!envelope.isAnswered()) {
      throw new ResponseStatusException(HttpStatus.CONFLICT,
          "The signer of " + documentReference + " has not answered, so the service has no event to send.");
    }
    envelopes.answerAgain(envelope);
    return ResponseEntity
        .noContent()
        .build();

  }

  private SigningEnvelopes.Envelope envelopeOf(
      final String documentReference) {

    return envelopes
        .envelope(documentReference)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
            "The service was never asked with the document reference " + documentReference + "."));

  }

}
