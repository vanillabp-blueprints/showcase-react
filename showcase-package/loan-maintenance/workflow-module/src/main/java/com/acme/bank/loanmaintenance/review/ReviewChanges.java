package com.acme.bank.loanmaintenance.review;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.acme.bank.audit.Change;
import com.acme.bank.audit.ChangeLog;
import com.acme.bank.audit.Value;
import com.acme.bank.loanmaintenance.model.Aggregate;

/**
 * Every change of a portfolio review: what differs from the state before, the person who caused
 * it and the moment. A scheduled review and the steps it causes are changes of the system. The
 * case page of a review shows them.
 */
@Component
public class ReviewChanges {

  @Autowired
  private ChangeLog changeLog;

  /**
   * The changes of a review, the oldest first.
   *
   * @param reviewNumber The number of the review.
   * @return The changes, empty if there is no such review.
   */
  public List<Change> of(
      final String reviewNumber) {

    return changeLog.of(Aggregate.class, reviewNumber, ReviewChanges::describe);

  }

  private static Map<String, Value> describe(
      final Aggregate review) {

    final var values = new LinkedHashMap<String, Value>();
    if (review.getKind() != null) {
      values.put("kind", new Value(review.getKind().english(), review.getKind().german()));
    }
    if (review.getStatus() != null) {
      values.put("status", new Value(review.getStatus().english(), review.getStatus().german()));
    }
    put(values, "requestedBy", review.getRequestedBy());
    put(values, "reason", review.getReason());
    put(values, "startedAt", review.getStartedAt());
    values.put("loansSelected", Value.same(review.getLoansSelected()));
    put(values, "selectedLoans", review
        .getSelectedLoans()
        .isEmpty() ? null : String.join(", ", review.getSelectedLoans()));
    put(values, "loansAtRisk", review
        .getLoansAtRisk()
        .isEmpty() ? null : String.join(", ", review.getLoansAtRisk()));
    put(values, "finishedAt", review.getFinishedAt());
    return values;

  }

  private static void put(
      final Map<String, Value> values,
      final String name,
      final Object value) {

    final var text = Value.same(value);
    if (text != null) {
      values.put(name, text);
    }

  }

}
