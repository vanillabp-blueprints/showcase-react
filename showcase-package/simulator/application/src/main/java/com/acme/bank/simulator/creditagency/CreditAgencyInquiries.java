package com.acme.bank.simulator.creditagency;

import java.net.URI;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.atomic.AtomicInteger;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.externalsystems.creditrating.callback.client.DefaultApi;
import com.acme.bank.externalsystems.creditrating.callback.client.model.CreditReport;
import com.acme.bank.externalsystems.creditrating.api.server.model.CreditReportRequest;


/**
 * What the simulated credit agency knows: every inquiry the bank made, and the answers it
 * sends. Like the real agency it takes the request, gives its own reference, and answers later
 * by calling the address the bank named. It tries again when the bank does not answer with 2xx,
 * and it stops when the bank does not know the inquiry (404).
 */
@Component
public class CreditAgencyInquiries {

  private static final Logger log = LoggerFactory.getLogger(CreditAgencyInquiries.class);

  /** How often the agency calls the bank back with one answer. The real one tries for 24 hours. */
  private static final int ATTEMPTS = 5;

  /** The agency reference of the first inquiry. The next ones count up from it. */
  private static final int FIRST_AGENCY_REFERENCE = 77_812_000;

  /** What the agency knows about one inquiry. */
  static final class Inquiry {

    final String requestReference;

    final String agencyReference;

    final String purpose;

    final String customerNumber;

    final URI callbackUrl;

    final Optional<Integer> score;

    final AtomicInteger requestsReceived = new AtomicInteger(1);

    final AtomicInteger answersTaken = new AtomicInteger();

    volatile Integer lastAnswerStatus;

    Inquiry(
        final String requestReference,
        final String agencyReference,
        final String purpose,
        final String customerNumber,
        final URI callbackUrl,
        final Optional<Integer> score) {

      this.requestReference = requestReference;
      this.agencyReference = agencyReference;
      this.purpose = purpose;
      this.customerNumber = customerNumber;
      this.callbackUrl = callbackUrl;
      this.score = score;

    }

  }

  private final ConcurrentHashMap<String, Inquiry> inquiries = new ConcurrentHashMap<>();

  private final AtomicInteger agencyReferences = new AtomicInteger(FIRST_AGENCY_REFERENCE);

  private final ScheduledExecutorService answers = Executors.newScheduledThreadPool(2, runnable -> {
    final var thread = new Thread(runnable, "credit-agency-answers");
    thread.setDaemon(true);
    return thread;
  });

  @Value("${simulator.credit-agency.answer-delay:PT0.3S}")
  private Duration answerDelay;

  @Value("${simulator.credit-agency.retry-delay:PT1S}")
  private Duration retryDelay;

  /**
   * The bank asks. A second request with the same reference is not a new inquiry: the agency
   * returns the reference of the first one and does not answer again.
   *
   * @param request What the bank asked.
   * @return The inquiry, and whether it is new.
   */
  Accepted accept(
      final CreditReportRequest request) {

    final var purpose = request.purpose() == null
        ? com.acme.bank.externalsystems.creditrating.api.server.model.InquiryPurpose.NEW_CREDIT
        : request.purpose();
    final var created = new AtomicInteger();
    final var inquiry = inquiries.computeIfAbsent(request.requestReference(), reference -> {
      created.incrementAndGet();
      return new Inquiry(
          reference,
          "AG-" + agencyReferences.incrementAndGet(),
          purpose.getValue(),
          request.customer().customerNumber(),
          request.callbackUrl(),
          AgencyScores.of(request.customer().customerNumber(), purpose));
    });
    if (created.get() == 0) {
      inquiry.requestsReceived.incrementAndGet();
      log.info("The inquiry '{}' came again, the agency gives the reference '{}' of the first one",
          inquiry.requestReference, inquiry.agencyReference);
      return new Accepted(inquiry, false);
    }

    log.info("The agency took the inquiry '{}' for customer '{}', purpose {}, as '{}'", inquiry.requestReference,
        inquiry.customerNumber, inquiry.purpose, inquiry.agencyReference);
    if (inquiry.score.isPresent()) {
      answers.schedule(() -> answer(inquiry, 1), answerDelay.toMillis(), java.util.concurrent.TimeUnit.MILLISECONDS);
    } else {
      log.info("The agency never answers customer '{}'", inquiry.customerNumber);
    }
    return new Accepted(inquiry, true);

  }

  /**
   * An inquiry the bank made.
   *
   * @param requestReference The reference of the bank.
   * @return The inquiry, or empty if the agency was never asked with this reference.
   */
  Optional<Inquiry> inquiry(
      final String requestReference) {

    return Optional.ofNullable(inquiries.get(requestReference));

  }

  /**
   * Sends the answer to an inquiry once more, as the real agency does when it did not see the 204
   * of the bank.
   *
   * @param inquiry An inquiry which has an answer.
   */
  void answerAgain(
      final Inquiry inquiry) {

    answer(inquiry, ATTEMPTS);

  }

  private void answer(
      final Inquiry inquiry,
      final int attempt) {

    final var report = new CreditReport(
        inquiry.agencyReference,
        inquiry.requestReference,
        inquiry.score.orElseThrow(),
        OffsetDateTime.now());
    try {
      final var status = callbackOf(inquiry)
          .creditReportReady(report)
          .getStatusCode()
          .value();
      inquiry.lastAnswerStatus = status;
      inquiry.answersTaken.incrementAndGet();
      log.info("The bank took the answer to '{}' with {}", inquiry.requestReference, status);
    } catch (RestClientResponseException refused) {
      inquiry.lastAnswerStatus = refused
          .getStatusCode()
          .value();
      log.warn("The bank answered the call about '{}' with {}", inquiry.requestReference,
          inquiry.lastAnswerStatus);
      if (inquiry.lastAnswerStatus != 404) {
        tryAgain(inquiry, attempt);
      }
    } catch (RuntimeException unreachable) {
      log.warn("The bank could not be reached about '{}': {}", inquiry.requestReference, unreachable.getMessage());
      tryAgain(inquiry, attempt);
    }

  }

  /**
   * The address of the bank as the generated client of the callback knows it: the client adds the
   * path {@code /} itself, so the address the bank named has to end without it.
   */
  private static DefaultApi callbackOf(
      final Inquiry inquiry) {

    final var address = inquiry
        .callbackUrl
        .toString()
        .replaceAll("/$", "");
    return HttpServiceProxyFactory
        .builderFor(RestClientAdapter.create(RestClient.create(address)))
        .build()
        .createClient(DefaultApi.class);

  }

  private void tryAgain(
      final Inquiry inquiry,
      final int attempt) {

    if (attempt >= ATTEMPTS) {
      log.warn("The agency gives up the answer to '{}' after {} calls", inquiry.requestReference, attempt);
      return;
    }
    answers.schedule(() -> answer(inquiry, attempt + 1), retryDelay.toMillis(),
        java.util.concurrent.TimeUnit.MILLISECONDS);

  }

  /**
   * The result of a request of the bank.
   *
   * @param inquiry The inquiry, new or the first one.
   * @param isNew   Whether the agency took it just now.
   */
  record Accepted(
      Inquiry inquiry,
      boolean isNew) {
  }

}
