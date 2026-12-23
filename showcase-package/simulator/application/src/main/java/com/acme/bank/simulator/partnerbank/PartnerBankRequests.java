package com.acme.bank.simulator.partnerbank;

import java.math.BigDecimal;
import java.net.URI;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.externalsystems.partneroffer.api.server.model.OfferRequest;
import com.acme.bank.externalsystems.partneroffer.callback.client.DefaultApi;
import com.acme.bank.externalsystems.partneroffer.callback.client.model.PartnerAnswer;

/**
 * What the three simulated partner banks know: every request the bank sent, and the answers they
 * send back. Like the real partner banks they take the request, give their own reference, and answer
 * later by calling the address the bank named. They try again when the bank does not answer with
 * 2xx, and they stop when the bank does not know the request (404) or refuses the answer as too
 * late (409).
 *
 * <p>
 * All three answer below one path, and the simulator tells them apart by the reference of the
 * request, which ends with the id of the partner bank. How each of them behaves is requirement 13.3:
 * North offers a margin of 1.10 % at once, South answers only after the reminder with 0.95 %, East
 * refuses at once. Every partner bank refuses a request with the score 790, which is all the
 * simulation can know about the customer, because a partner bank gets no customer number.
 * </p>
 */
@Component
public class PartnerBankRequests {

  private static final Logger log = LoggerFactory.getLogger(PartnerBankRequests.class);

  /** How often a partner bank calls the bank back with one answer. The real ones keep trying for longer. */
  private static final int ATTEMPTS = 5;

  /** The score every partner bank refuses. It is the score of customer C-100008. */
  private static final int REFUSED_SCORE = 790;

  /** How long the simulated offers hold, from the day they are made. The bank wants 30 days at least. */
  private static final int OFFERS_HOLD_DAYS = 60;

  private static final ZoneId ZONE = ZoneId.of("Europe/Vienna");

  private static final Pattern PARTNER_BANK = Pattern.compile(".*-(PB-[A-Z0-9]+)");

  /** What a partner bank does with a request. */
  enum Behaviour {

    OFFERS_AT_ONCE,

    OFFERS_AFTER_REMINDER,

    REFUSES_AT_ONCE;

    static Behaviour of(
        final String partnerBankId,
        final int creditScore) {

      if (creditScore == REFUSED_SCORE) {
        return REFUSES_AT_ONCE;
      }
      return switch (partnerBankId) {
        case "PB-NORTH" -> OFFERS_AT_ONCE;
        case "PB-SOUTH" -> OFFERS_AFTER_REMINDER;
        default -> REFUSES_AT_ONCE;
      };

    }

  }

  /** What a partner bank knows about one request. */
  static final class Request {

    final String requestReference;

    final String partnerBankId;

    final String partnerReference;

    final String loanRequestNumber;

    final BigDecimal shareAmount;

    final BigDecimal loanAmount;

    final String currency;

    final int termMonths;

    final String riskClass;

    final int creditScore;

    final URI callbackUrl;

    final OffsetDateTime receivedAt = OffsetDateTime.now(ZONE);

    final Behaviour behaviour;

    final AtomicInteger requestsReceived = new AtomicInteger(1);

    final AtomicInteger remindersReceived = new AtomicInteger();

    final AtomicInteger answersTaken = new AtomicInteger();

    volatile String status = "WAITING";

    volatile Integer lastAnswerStatus;

    Request(
        final OfferRequest request,
        final String partnerBankId,
        final String partnerReference) {

      this.requestReference = request.requestReference();
      this.partnerBankId = partnerBankId;
      this.partnerReference = partnerReference;
      this.loanRequestNumber = request.loanRequestNumber();
      this.shareAmount = request.shareAmount();
      this.loanAmount = request.loanAmount();
      this.currency = request.currency().getValue();
      this.termMonths = request.termMonths();
      this.riskClass = request.riskClass().getValue();
      this.creditScore = request.creditScore();
      this.callbackUrl = request.callbackUrl();
      this.behaviour = Behaviour.of(partnerBankId, request.creditScore());

    }

    boolean isAnswered() {

      return !status.equals("WAITING");

    }

  }

  private final ConcurrentHashMap<String, Request> requests = new ConcurrentHashMap<>();

  /** The partner banks which take requests and reminders and never answer. A test makes one silent. */
  private final Set<String> silent = ConcurrentHashMap.newKeySet();

  private final AtomicInteger partnerReferenceNumbers = new AtomicInteger(55100);

  private final ScheduledExecutorService answers = Executors.newScheduledThreadPool(3, runnable -> {
    final var thread = new Thread(runnable, "partner-bank-answers");
    thread.setDaemon(true);
    return thread;
  });

  @Value("${simulator.partner-bank.answer-delay:PT0.3S}")
  private Duration answerDelay;

  @Value("${simulator.partner-bank.retry-delay:PT1S}")
  private Duration retryDelay;

  /**
   * The bank asks a partner bank to take a share. A second request with the same reference is not a
   * new request: the partner bank gives the reference of the first one and does not answer again.
   *
   * @param offerRequest What the bank sent.
   * @return The request, and whether it is new.
   * @throws IllegalArgumentException If the reference does not name a partner bank.
   */
  Accepted accept(
      final OfferRequest offerRequest) {

    final var matcher = PARTNER_BANK.matcher(offerRequest.requestReference());
    if (!matcher.matches()) {
      throw new IllegalArgumentException("requestReference does not end with the id of a partner bank.");
    }
    final var partnerBankId = matcher.group(1);
    final var created = new AtomicInteger();
    final var request = requests.computeIfAbsent(offerRequest.requestReference(), reference -> {
      created.incrementAndGet();
      return new Request(offerRequest, partnerBankId, initialOf(partnerBankId) + "-" + partnerReferenceNumbers.incrementAndGet());
    });
    if (created.get() == 0) {
      request.requestsReceived.incrementAndGet();
      log.info("The request '{}' came again, the partner bank gives the reference '{}' of the first one",
          request.requestReference, request.partnerReference);
      return new Accepted(request, false);
    }

    log.info("The partner bank '{}' took the request '{}' for {} of {} as '{}', behaviour {}", partnerBankId,
        request.requestReference, request.shareAmount, request.loanAmount, request.partnerReference,
        request.behaviour);
    if (request.behaviour != Behaviour.OFFERS_AFTER_REMINDER) {
      answers.schedule(() -> answer(request, 1), answerDelay.toMillis(), TimeUnit.MILLISECONDS);
    }
    return new Accepted(request, true);

  }

  /**
   * A request by the reference of the bank.
   *
   * @param requestReference The reference of the bank.
   * @return The request, or empty if no partner bank was asked with this reference.
   */
  Optional<Request> request(
      final String requestReference) {

    return Optional.ofNullable(requests.get(requestReference));

  }

  /**
   * A request by the reference the partner bank gave.
   *
   * @param partnerReference The reference of the partner bank.
   * @return The request, or empty if there is none.
   */
  Optional<Request> requestOfPartner(
      final String partnerReference) {

    return requests
        .values()
        .stream()
        .filter(request -> request.partnerReference.equals(partnerReference))
        .findFirst();

  }

  /**
   * The bank reminds a partner bank. The partner bank which answers only after a reminder answers a
   * moment after the first one. A second reminder does nothing.
   *
   * @param request A request which is not answered.
   */
  void remind(
      final Request request) {

    final var reminders = request.remindersReceived.incrementAndGet();
    log.info("The partner bank '{}' was reminded of '{}', {} reminder(s) so far", request.partnerBankId,
        request.partnerReference, reminders);
    if ((reminders == 1) && (request.behaviour == Behaviour.OFFERS_AFTER_REMINDER)) {
      answers.schedule(() -> answer(request, 1), answerDelay.toMillis(), TimeUnit.MILLISECONDS);
    }

  }

  /**
   * From now on the partner bank takes requests and reminders and does not answer.
   *
   * @param partnerBankId The partner bank, for example {@code PB-SOUTH}.
   */
  void silence(
      final String partnerBankId) {

    silent.add(partnerBankId);
    log.info("The partner bank '{}' says nothing from now on", partnerBankId);

  }

  /**
   * The partner bank answers again. A request which it never answered stays unanswered.
   *
   * @param partnerBankId The partner bank, for example {@code PB-SOUTH}.
   */
  void unsilence(
      final String partnerBankId) {

    silent.remove(partnerBankId);

  }

  private void answer(
      final Request request,
      final int attempt) {

    if (silent.contains(request.partnerBankId)) {
      log.info("The partner bank '{}' says nothing about '{}'", request.partnerBankId, request.requestReference);
      return;
    }
    synchronized (request) {
      if (!request.isAnswered()) {
        request.status = (request.behaviour == Behaviour.REFUSES_AT_ONCE)
            ? "REFUSED"
            : "OFFERED";
      }
    }
    final var refused = request.status.equals("REFUSED");
    final var answer = refused
        ? new PartnerAnswer(request.partnerReference, request.requestReference, PartnerAnswer.AnswerEnum.REFUSAL, null,
            null, null, (request.creditScore == REFUSED_SCORE)
                ? "The risk is above our limit."
                : "Our limit for this sector is used up.")
        : new PartnerAnswer(request.partnerReference, request.requestReference, PartnerAnswer.AnswerEnum.OFFER,
            marginOf(request), request.shareAmount, LocalDate
                .now(ZONE)
                .plusDays(OFFERS_HOLD_DAYS),
            null);
    try {
      final var status = callbackOf(request)
          .partnerAnswered(answer)
          .getStatusCode()
          .value();
      request.lastAnswerStatus = status;
      request.answersTaken.incrementAndGet();
      log.info("The bank took the {} of '{}' with {}", answer.answer(), request.requestReference, status);
    } catch (RestClientResponseException refusedByBank) {
      request.lastAnswerStatus = refusedByBank
          .getStatusCode()
          .value();
      log.warn("The bank answered the call about '{}' with {}", request.requestReference, request.lastAnswerStatus);
      if ((request.lastAnswerStatus != 404) && (request.lastAnswerStatus != 409)) {
        tryAgain(request, attempt);
      }
    } catch (RuntimeException unreachable) {
      log.warn("The bank could not be reached about '{}': {}", request.requestReference, unreachable.getMessage());
      tryAgain(request, attempt);
    }

  }

  private static BigDecimal marginOf(
      final Request request) {

    return request.partnerBankId.equals("PB-SOUTH")
        ? new BigDecimal("0.95")
        : new BigDecimal("1.10");

  }

  private static String initialOf(
      final String partnerBankId) {

    return partnerBankId
        .substring("PB-".length(), "PB-".length() + 1);

  }

  /**
   * The address of the bank as the generated client of the callback knows it: the client adds the
   * path {@code /} itself, so the address the bank named has to end without it.
   */
  private static DefaultApi callbackOf(
      final Request request) {

    final var address = request
        .callbackUrl
        .toString()
        .replaceAll("/$", "");
    return HttpServiceProxyFactory
        .builderFor(RestClientAdapter.create(RestClient.create(address)))
        .build()
        .createClient(DefaultApi.class);

  }

  private void tryAgain(
      final Request request,
      final int attempt) {

    if (attempt >= ATTEMPTS) {
      log.warn("The partner bank gives up the answer to '{}' after {} calls", request.requestReference, attempt);
      return;
    }
    answers.schedule(() -> answer(request, attempt + 1), retryDelay.toMillis(), TimeUnit.MILLISECONDS);

  }

  /**
   * The result of a request of the bank.
   *
   * @param request The request, new or the first one.
   * @param isNew   Whether the partner bank took it just now.
   */
  record Accepted(
      Request request,
      boolean isNew) {
  }

}
