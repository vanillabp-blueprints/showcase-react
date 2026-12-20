package com.acme.bank.audit;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;

import org.hibernate.envers.AuditReaderFactory;
import org.springframework.transaction.annotation.Transactional;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

/**
 * Reads the history of an aggregate: every state it had, as the difference to the state before.
 * Which values matter to a reader of the case is the business of the module which owns the
 * aggregate, so the module describes a state, and this class finds out what differs.
 */
public class ChangeLog {

  /** All times of the bank are Vienna time. */
  private static final ZoneId BANK_TIME = ZoneId.of("Europe/Vienna");

  @PersistenceContext
  private EntityManager entityManager;

  /**
   * The changes of an aggregate, the oldest first. A state which differs from the one before in
   * nothing the module describes is left out.
   *
   * @param <T>      The aggregate.
   * @param type     The class of the aggregate.
   * @param id       Its id.
   * @param describe The values of a state which a reader sees, by name. The order of the map is
   *                 the order of the changes.
   * @return The changes, empty if the aggregate never existed.
   */
  @Transactional(readOnly = true)
  public <T> List<Change> of(
      final Class<T> type,
      final Object id,
      final Function<T, Map<String, Value>> describe) {

    final var reader = AuditReaderFactory.get(entityManager);
    final var changes = new ArrayList<Change>();
    Map<String, Value> before = Map.of();
    for (final var revision : reader.getRevisions(type, id)) {
      final var state = reader.find(type, id, revision);
      if (state == null) {
        continue;
      }
      final var now = describe.apply(state);
      final var previous = before;
      final var fields = new ArrayList<FieldChange>();
      now.forEach((field, value) -> {
        if (!Objects.equals(previous.get(field), value)) {
          fields.add(new FieldChange(field, previous.get(field), value));
        }
      });
      previous
          .keySet()
          .stream()
          .filter(field -> !now.containsKey(field))
          .forEach(field -> fields.add(new FieldChange(field, previous.get(field), null)));
      before = now;
      if (fields.isEmpty()) {
        continue;
      }
      final var change = reader.findRevision(AuditedChange.class, revision);
      changes.add(new Change(
          change.getId(),
          OffsetDateTime.ofInstant(Instant.ofEpochMilli(change.getTimestamp()), BANK_TIME),
          change.getChangedBy(),
          List.copyOf(fields)));
    }
    return List.copyOf(changes);

  }

}
