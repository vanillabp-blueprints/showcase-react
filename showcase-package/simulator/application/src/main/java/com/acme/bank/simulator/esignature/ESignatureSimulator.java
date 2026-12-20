package com.acme.bank.simulator.esignature;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.acme.bank.externalsystems.esignature.api.server.DefaultApi;
import com.acme.bank.externalsystems.esignature.api.server.model.Envelope;
import com.acme.bank.externalsystems.esignature.api.server.model.EnvelopeRequest;

/**
 * The simulated e-signature service. It answers like the real one: 201 and its own envelope when
 * it takes a contract, 200 and the first envelope when the same document reference comes again,
 * 409 for voiding an envelope which was signed, and the signature later, by calling the address
 * the bank named.
 *
 * <p>
 * The interface comes from {@link DefaultApi}, generated from {@code e-signature.yaml}. What the
 * service knows, and what the signer does, is in {@link SigningEnvelopes}.
 * </p>
 */
@RestController
public class ESignatureSimulator implements DefaultApi {

  @Autowired
  private SigningEnvelopes envelopes;

  @Override
  public ResponseEntity<Envelope> createEnvelope(
      final EnvelopeRequest envelopeRequest) {

    if (!envelopeRequest.signer().email().matches("[^@\\s]+@[^@\\s]+")) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "signer.email is not a valid e-mail address.");
    }
    final var accepted = envelopes.accept(envelopeRequest);
    return ResponseEntity
        .status(accepted.isNew()
            ? HttpStatus.CREATED
            : HttpStatus.OK)
        .body(asEnvelope(accepted.envelope()));

  }

  @Override
  public ResponseEntity<Envelope> getEnvelope(
      final String envelopeId) {

    return ResponseEntity.ok(asEnvelope(byId(envelopeId)));

  }

  @Override
  public ResponseEntity<Void> voidEnvelope(
      final String envelopeId) {

    final var envelope = byId(envelopeId);
    if (!envelopes.voidEnvelope(envelope)) {
      throw new ResponseStatusException(HttpStatus.CONFLICT,
          "Envelope " + envelopeId + " was " + envelope.status.toLowerCase() + " already.");
    }
    return ResponseEntity
        .noContent()
        .build();

  }

  private SigningEnvelopes.Envelope byId(
      final String envelopeId) {

    return envelopes
        .envelopeById(envelopeId)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
            "Envelope " + envelopeId + " does not exist."));

  }

  private static Envelope asEnvelope(
      final SigningEnvelopes.Envelope envelope) {

    return new Envelope(
        envelope.envelopeId,
        envelope.documentReference,
        Envelope.StatusEnum.fromValue(envelope.status));

  }

}
