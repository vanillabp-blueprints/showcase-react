package com.acme.bank.simulator.esignature;

import java.net.URI;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Base64;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.externalsystems.esignature.api.server.model.EnvelopeRequest;
import com.acme.bank.externalsystems.esignature.callback.client.DefaultApi;
import com.acme.bank.externalsystems.esignature.callback.client.model.EnvelopeEvent;

/**
 * What the simulated e-signature service knows: every envelope the bank sent, and the events it
 * sends back. Like the real service it takes the contract, gives its own envelope id, and
 * reports later by calling the address the bank named. It tries again when the bank does not
 * answer with 2xx, and it stops when the bank does not know the envelope (404).
 *
 * <p>
 * The signer decides what happens, and the simulator reads it from the e-mail address of the
 * signer, which is all it gets (requirement 13.2): Jack Nosign declines, Jim Avoidance never
 * answers, everybody else signs a moment after the contract arrived.
 * </p>
 */
@Component
public class SigningEnvelopes {

  private static final Logger log = LoggerFactory.getLogger(SigningEnvelopes.class);

  /** How often the service calls the bank back with one event. The real one keeps trying for longer. */
  private static final int ATTEMPTS = 5;

  /** The time zone the simulated service reports in, so a date of signing is a date in Vienna. */
  private static final ZoneId ZONE = ZoneId.of("Europe/Vienna");

  /** What a signer does with a contract. */
  enum Behaviour {

    SIGNS,

    DECLINES,

    NEVER_ANSWERS;

    static Behaviour of(
        final String email) {

      if (email.startsWith("jack.nosign@")) {
        return DECLINES;
      }
      if (email.startsWith("jim.avoidance@")) {
        return NEVER_ANSWERS;
      }
      return SIGNS;

    }

  }

  /** What the service knows about one envelope. */
  static final class Envelope {

    final String documentReference;

    final String envelopeId;

    final String title;

    final String signerName;

    final String signerEmail;

    final String language;

    final OffsetDateTime expiresAt;

    final byte[] pdf;

    final URI callbackUrl;

    final Behaviour behaviour;

    final AtomicInteger requestsReceived = new AtomicInteger(1);

    final AtomicInteger answersTaken = new AtomicInteger();

    volatile String status = "SENT";

    volatile OffsetDateTime answeredAt;

    volatile Integer lastAnswerStatus;

    Envelope(
        final EnvelopeRequest request,
        final String envelopeId) {

      this.documentReference = request.documentReference();
      this.envelopeId = envelopeId;
      this.title = request.title();
      this.signerName = request.signer().name();
      this.signerEmail = request.signer().email();
      this.language = request.signer().language() == null
          ? "en"
          : request.signer().language().getValue();
      this.expiresAt = request.expiresAt();
      this.pdf = Base64.getDecoder().decode(request.documentPdfBase64());
      this.callbackUrl = request.callbackUrl();
      this.behaviour = Behaviour.of(request.signer().email());

    }

    boolean isAnswered() {

      return "SIGNED".equals(status) || "DECLINED".equals(status);

    }

  }

  private final ConcurrentHashMap<String, Envelope> envelopes = new ConcurrentHashMap<>();

  private final AtomicInteger envelopeNumbers = new AtomicInteger(0x9f2c40);

  private final ScheduledExecutorService answers = Executors.newScheduledThreadPool(2, runnable -> {
    final var thread = new Thread(runnable, "e-signature-answers");
    thread.setDaemon(true);
    return thread;
  });

  @Value("${simulator.e-signature.answer-delay:PT0.5S}")
  private Duration answerDelay;

  @Value("${simulator.e-signature.retry-delay:PT1S}")
  private Duration retryDelay;

  /**
   * The bank sends a contract. A second contract with the same document reference is not a new
   * envelope: the service returns the first one and does not answer again.
   *
   * @param request What the bank sent.
   * @return The envelope, and whether it is new.
   */
  Accepted accept(
      final EnvelopeRequest request) {

    final var created = new AtomicInteger();
    final var envelope = envelopes.computeIfAbsent(request.documentReference(), reference -> {
      created.incrementAndGet();
      return new Envelope(request, "ENV-" + Integer.toHexString(envelopeNumbers.incrementAndGet()));
    });
    if (created.get() == 0) {
      envelope.requestsReceived.incrementAndGet();
      log.info("The contract '{}' came again, the service gives the envelope '{}' of the first one",
          envelope.documentReference, envelope.envelopeId);
      return new Accepted(envelope, false);
    }

    log.info("The service sent the contract '{}' to '{}' as '{}', signer behaviour {}", envelope.documentReference,
        envelope.signerEmail, envelope.envelopeId, envelope.behaviour);
    if (envelope.behaviour != Behaviour.NEVER_ANSWERS) {
      answers.schedule(() -> answer(envelope, 1), answerDelay.toMillis(), TimeUnit.MILLISECONDS);
    }
    return new Accepted(envelope, true);

  }

  /**
   * An envelope the bank sent.
   *
   * @param documentReference The reference of the bank.
   * @return The envelope, or empty if the service was never asked with this reference.
   */
  Optional<Envelope> envelope(
      final String documentReference) {

    return Optional.ofNullable(envelopes.get(documentReference));

  }

  /**
   * An envelope by the id the service gave.
   *
   * @param envelopeId The id of the service.
   * @return The envelope, or empty if there is none.
   */
  Optional<Envelope> envelopeById(
      final String envelopeId) {

    return envelopes
        .values()
        .stream()
        .filter(envelope -> envelope.envelopeId.equals(envelopeId))
        .findFirst();

  }

  /**
   * Voids an envelope which is open. Voiding a voided envelope does nothing.
   *
   * @param envelope The envelope.
   * @return False if the signer answered already and the envelope cannot be voided.
   */
  boolean voidEnvelope(
      final Envelope envelope) {

    synchronized (envelope) {
      if (envelope.isAnswered()) {
        return false;
      }
      envelope.status = "VOIDED";
      log.info("The envelope '{}' is voided", envelope.envelopeId);
      return true;
    }

  }

  /**
   * Sends the event of an answered envelope once more, as the real service does when it did not
   * see the 204 of the bank.
   *
   * @param envelope An envelope which the signer answered.
   */
  void answerAgain(
      final Envelope envelope) {

    answer(envelope, ATTEMPTS);

  }

  private void answer(
      final Envelope envelope,
      final int attempt) {

    synchronized (envelope) {
      if (envelope.status.equals("VOIDED")) {
        log.info("The signer of '{}' cannot sign, the envelope is voided", envelope.envelopeId);
        return;
      }
      if (!envelope.isAnswered()) {
        envelope.status = (envelope.behaviour == Behaviour.DECLINES)
            ? "DECLINED"
            : "SIGNED";
        envelope.answeredAt = OffsetDateTime.now(ZONE);
      }
    }
    final var declined = envelope.status.equals("DECLINED");
    final var event = new EnvelopeEvent(
        envelope.envelopeId,
        envelope.documentReference,
        declined
            ? EnvelopeEvent.EventEnum.DECLINED
            : EnvelopeEvent.EventEnum.SIGNED,
        envelope.answeredAt,
        declined
            ? "I found a better offer."
            : null);
    try {
      final var status = callbackOf(envelope)
          .envelopeCompleted(event)
          .getStatusCode()
          .value();
      envelope.lastAnswerStatus = status;
      envelope.answersTaken.incrementAndGet();
      log.info("The bank took the event {} of '{}' with {}", event.event(), envelope.documentReference, status);
    } catch (RestClientResponseException refused) {
      envelope.lastAnswerStatus = refused
          .getStatusCode()
          .value();
      log.warn("The bank answered the call about '{}' with {}", envelope.documentReference, envelope.lastAnswerStatus);
      if (envelope.lastAnswerStatus != 404) {
        tryAgain(envelope, attempt);
      }
    } catch (RuntimeException unreachable) {
      log.warn("The bank could not be reached about '{}': {}", envelope.documentReference, unreachable.getMessage());
      tryAgain(envelope, attempt);
    }

  }

  /**
   * The address of the bank as the generated client of the callback knows it: the client adds the
   * path {@code /} itself, so the address the bank named has to end without it.
   */
  private static DefaultApi callbackOf(
      final Envelope envelope) {

    final var address = envelope
        .callbackUrl
        .toString()
        .replaceAll("/$", "");
    return HttpServiceProxyFactory
        .builderFor(RestClientAdapter.create(RestClient.create(address)))
        .build()
        .createClient(DefaultApi.class);

  }

  private void tryAgain(
      final Envelope envelope,
      final int attempt) {

    if (attempt >= ATTEMPTS) {
      log.warn("The service gives up the event of '{}' after {} calls", envelope.documentReference, attempt);
      return;
    }
    answers.schedule(() -> answer(envelope, attempt + 1), retryDelay.toMillis(), TimeUnit.MILLISECONDS);

  }

  /**
   * The result of a request of the bank.
   *
   * @param envelope The envelope, new or the first one.
   * @param isNew    Whether the service took it just now.
   */
  record Accepted(
      Envelope envelope,
      boolean isNew) {
  }

}
