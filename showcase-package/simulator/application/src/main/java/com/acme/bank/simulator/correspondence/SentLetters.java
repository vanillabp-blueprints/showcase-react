package com.acme.bank.simulator.correspondence;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.acme.bank.externalsystems.correspondence.api.server.model.LetterRequest;

/**
 * What the simulated correspondence service has taken: every letter by its reference. Like the
 * real service it sends a letter once per reference, and a second request with the same
 * reference gets the id of the first.
 */
@Component
public class SentLetters {

  private static final Logger log = LoggerFactory.getLogger(SentLetters.class);

  private static final Set<String> CUSTOMERS = Set.of("C-100001", "C-100002", "C-100003", "C-100004", "C-100005",
      "C-100006", "C-100007", "C-100008");

  private static final Set<String> PARTNER_BANKS = Set.of("PB-NORTH", "PB-SOUTH", "PB-EAST");

  private static final Set<String> MAILBOXES = Set.of("RISK_TEAM", "HEAD_OF_LENDING", "RISK_MANAGERS");

  /** What a template needs in its data, as far as the requirement and the API file name it. */
  private static final Map<String, List<String>> REQUIRED_DATA = Map.of(
      "LOAN_REJECTED", List.of("reason"));

  /** What the service knows about one letter. */
  static final class Letter {

    final String reference;

    final String letterId;

    final LetterRequest request;

    final AtomicInteger requestsReceived = new AtomicInteger(1);

    final AtomicInteger timesSent = new AtomicInteger(1);

    /** The place of this letter in the order the service sent its letters, counted from 1. */
    final int sequenceNumber;

    Letter(
        final LetterRequest request,
        final String letterId,
        final int sequenceNumber) {

      this.reference = request.reference();
      this.letterId = letterId;
      this.request = request;
      this.sequenceNumber = sequenceNumber;

    }

  }

  private final ConcurrentHashMap<String, Letter> letters = new ConcurrentHashMap<>();

  private final AtomicInteger letterNumbers = new AtomicInteger(880);

  private final AtomicInteger sentLetters = new AtomicInteger();

  /**
   * The bank asks for a letter.
   *
   * @param request What to send, to whom.
   * @return The letter, and whether it is new.
   * @throws UnknownRecipient If the recipient does not exist.
   * @throws InvalidLetter    If data the template needs is missing.
   */
  Accepted accept(
      final LetterRequest request) {

    final var existing = letters.get(request.reference());
    if (existing != null) {
      existing.requestsReceived.incrementAndGet();
      log.info("The letter '{}' came again, nothing is sent again", request.reference());
      return new Accepted(existing, false);
    }

    checkRecipient(request);
    checkData(request);
    final var created = new AtomicInteger();
    final var letter = letters.computeIfAbsent(request.reference(), reference -> {
      created.incrementAndGet();
      return new Letter(request, "LT-" + java.time.LocalDate.now().toString().replace("-", "") + "-"
          + String.format("%06d", letterNumbers.incrementAndGet()), sentLetters.incrementAndGet());
    });
    if (created.get() == 0) {
      letter.requestsReceived.incrementAndGet();
      return new Accepted(letter, false);
    }
    log.info("The service sends the letter '{}' ({}) to {} '{}' in {}", request.reference(), request.template(),
        request.recipient().kind(), request.recipient().id(), request.language());
    return new Accepted(letter, true);

  }

  Optional<Letter> letter(
      final String reference) {

    return Optional.ofNullable(letters.get(reference));

  }

  private static void checkRecipient(
      final LetterRequest request) {

    final var recipient = request.recipient();
    final var known = switch (recipient.kind()) {
      case CUSTOMER -> CUSTOMERS.contains(recipient.id());
      case PARTNER_BANK -> PARTNER_BANKS.contains(recipient.id());
      case INTERNAL_MAILBOX -> MAILBOXES.contains(recipient.id());
    };
    if (!known) {
      throw new UnknownRecipient(recipient.kind() + " " + recipient.id() + " does not exist.");
    }

  }

  private static void checkData(
      final LetterRequest request) {

    for (final var key : REQUIRED_DATA.getOrDefault(request.template().getValue(), List.of())) {
      if (!request.data().containsKey(key)) {
        throw new InvalidLetter("Template " + request.template().getValue() + " needs data." + key + ".");
      }
    }

  }

  /** The recipient of a letter does not exist. */
  static class UnknownRecipient extends RuntimeException {

    private static final long serialVersionUID = 1L;

    UnknownRecipient(
        final String message) {

      super(message);

    }

  }

  /** A letter lacks what its template needs. */
  static class InvalidLetter extends RuntimeException {

    private static final long serialVersionUID = 1L;

    InvalidLetter(
        final String message) {

      super(message);

    }

  }

  /**
   * The result of a request of the bank.
   *
   * @param letter The letter, new or the first one.
   * @param isNew  Whether the service took it just now.
   */
  record Accepted(
      Letter letter,
      boolean isNew) {
  }

}
