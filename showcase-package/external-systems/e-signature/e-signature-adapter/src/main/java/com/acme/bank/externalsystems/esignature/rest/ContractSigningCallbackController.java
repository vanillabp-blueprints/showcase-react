package com.acme.bank.externalsystems.esignature.rest;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

import com.acme.bank.externalsystems.esignature.SignatureEvent;
import com.acme.bank.externalsystems.esignature.SignatureEvents;
import com.acme.bank.externalsystems.esignature.UnknownEnvelopeException;
import com.acme.bank.externalsystems.esignature.callback.server.DefaultApi;
import com.acme.bank.externalsystems.esignature.callback.server.model.EnvelopeEvent;

/**
 * The address the e-signature service calls when the signer signed or declined. The paths and the
 * answers come from {@link DefaultApi}, generated from {@code e-signature-callback.yaml}. The
 * controller only turns the event into the words of the port and hands it to the module.
 *
 * <p>
 * The bank answers 204 when it took the event, and also when it took the same event before. It
 * answers 404 when it does not know the envelope. The service tries again on any other answer, so
 * a failure of the module is not hidden here.
 * </p>
 */
@RestController
public class ContractSigningCallbackController implements DefaultApi {

  private final SignatureEvents events;

  public ContractSigningCallbackController(
      final SignatureEvents events) {

    this.events = events;

  }

  @Override
  public ResponseEntity<Void> envelopeCompleted(
      final EnvelopeEvent envelopeEvent) {

    final var event = new SignatureEvent(
        envelopeEvent.envelopeId(),
        envelopeEvent.documentReference(),
        SignatureEvent.Outcome.valueOf(envelopeEvent
            .event()
            .name()),
        envelopeEvent.occurredAt(),
        envelopeEvent.declineReason());
    try {
      events.take(event);
      return ResponseEntity
          .noContent()
          .build();
    } catch (UnknownEnvelopeException unknown) {
      return ResponseEntity
          .notFound()
          .build();
    }

  }

}
