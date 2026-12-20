package com.acme.bank.audit;

import org.hibernate.envers.RevisionListener;

/**
 * Gives a new change the person who is causing it. Envers creates the listener itself, so it
 * cannot be given anything. The person travels on the thread, see {@link ChangeBeingMade}.
 */
public class ChangeListener implements RevisionListener {

  @Override
  public void newRevision(
      final Object revisionEntity) {

    ((AuditedChange) revisionEntity).setChangedBy(ChangeBeingMade
        .person()
        .orElse(null));

  }

}
