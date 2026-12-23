package com.acme.bank.simulator.corebanking;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.acme.bank.externalsystems.corebanking.api.server.model.LoanPayout;

/**
 * What the simulated core banking paid out: one loan account per loan request number. Like the
 * real system it opens an account once, and a second request with the same number gets the
 * account of the first.
 */
@Component
public class LoanPayouts {

  private static final Logger log = LoggerFactory.getLogger(LoanPayouts.class);

  /** What the system knows about one payout. */
  static final class Payout {

    final String loanAccountNumber;

    final LoanPayout request;

    final OffsetDateTime paidOutAt;

    final AtomicInteger requestsReceived = new AtomicInteger(1);

    Payout(
        final String loanAccountNumber,
        final LoanPayout request) {

      this.loanAccountNumber = loanAccountNumber;
      this.request = request;
      this.paidOutAt = OffsetDateTime.now();

    }

  }

  /**
   * The result of a request of the bank.
   *
   * @param payout The payout, new or the first one.
   * @param isNew  Whether the system opened the account just now.
   */
  record Accepted(
      Payout payout,
      boolean isNew) {
  }

  private final ConcurrentHashMap<String, Payout> payouts = new ConcurrentHashMap<>();

  private final AtomicInteger accountNumbers = new AtomicInteger(4471180);

  Accepted accept(
      final LoanPayout request) {

    final var created = new AtomicInteger();
    final var payout = payouts.computeIfAbsent(request.loanRequestNumber(), number -> {
      created.incrementAndGet();
      return new Payout(String.format("LA-%010d", accountNumbers.incrementAndGet()), request);
    });
    if (created.get() == 0) {
      payout.requestsReceived.incrementAndGet();
      log.info("The payout of '{}' came again, nothing is paid twice", request.loanRequestNumber());
      return new Accepted(payout, false);
    }
    log.info("Core banking pays out {} EUR of '{}' to {} on the new loan account '{}'", request.amount(),
        request.loanRequestNumber(), request.payoutIban(), payout.loanAccountNumber);
    return new Accepted(payout, true);

  }

  Optional<Payout> payout(
      final String loanRequestNumber) {

    return Optional.ofNullable(payouts.get(loanRequestNumber));

  }

}
