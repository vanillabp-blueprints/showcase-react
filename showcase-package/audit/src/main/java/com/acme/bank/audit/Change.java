package com.acme.bank.audit;

import java.time.OffsetDateTime;
import java.util.List;

/**
 * One change of a case: what is different afterwards, who caused it and when.
 *
 * @param revision The number of the change, growing with every change of the application.
 * @param at       The moment of the change.
 * @param by       The user name of the person who caused it, or {@code null} for the system.
 * @param fields   What changed, in the order of the case page.
 */
public record Change(
    long revision,
    OffsetDateTime at,
    String by,
    List<FieldChange> fields) {

  /**
   * Whether no person caused the change.
   *
   * @return {@code true} for the system.
   */
  public boolean bySystem() {

    return by == null;

  }

}
