package com.acme.bank.simulator.corebanking;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.acme.bank.externalsystems.corebanking.api.server.model.OverdraftLimit;

/**
 * The overdraft limits the simulated core banking set: one per current account. Like the real
 * system it sets a limit once per reference, and a second call with the same reference changes
 * nothing and gets the answer of the first.
 */
@Component
public class OverdraftLimits {

  private static final Logger log = LoggerFactory.getLogger(OverdraftLimits.class);

  /** What the system knows about the limit of one current account. */
  static final class Limit {

    final OverdraftLimit request;

    final OffsetDateTime setAt;

    final AtomicInteger requestsReceived = new AtomicInteger(1);

    Limit(
        final OverdraftLimit request) {

      this.request = request;
      this.setAt = OffsetDateTime.now();

    }

  }

  private final ConcurrentHashMap<String, Limit> limits = new ConcurrentHashMap<>();

  /**
   * Sets the limit of an account. A call with the reference of the limit the account has now
   * changes nothing.
   *
   * @param iban    The current account.
   * @param request The limit and the reference.
   * @return The limit the account has after the call.
   */
  Limit set(
      final String iban,
      final OverdraftLimit request) {

    return limits.compute(iban, (account, current) -> {
      if ((current != null) && current.request.reference().equals(request.reference())) {
        current.requestsReceived.incrementAndGet();
        log.info("The limit of '{}' for '{}' came again, nothing changes", account, request.reference());
        return current;
      }
      log.info("Core banking sets the overdraft limit of '{}' to {} EUR for '{}'", account, request.limit(),
          request.reference());
      return new Limit(request);
    });

  }

  Optional<Limit> limit(
      final String iban) {

    return Optional.ofNullable(limits.get(iban));

  }

}
