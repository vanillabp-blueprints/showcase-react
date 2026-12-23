package com.acme.bank.audit;

import org.hibernate.envers.RevisionEntity;
import org.hibernate.envers.RevisionNumber;
import org.hibernate.envers.RevisionTimestamp;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/**
 * One change of the data of the application: the number, the moment and the person who caused
 * it. Hibernate Envers writes one row for every transaction which changes an audited aggregate,
 * and the rows of the audit tables point to it.
 *
 * <p>
 * Envers allows one such entity per persistence unit, and both workflow modules share the unit.
 * That is why the entity is not part of one of the modules.
 * </p>
 */
@Entity
@Table(name = "CHANGE_REVISION")
@RevisionEntity(ChangeListener.class)
@Getter
@Setter
public class AuditedChange {

  /** The number Envers gives the change, growing with every change of the application. */
  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  @RevisionNumber
  private long id;

  /** The moment of the change in milliseconds since 1970, which is when the transaction wrote it. */
  @RevisionTimestamp
  private long timestamp;

  /** The user name of the person who caused the change, or {@code null} if no person did: the system did. */
  private String changedBy;

}
