package com.acme.bank.loanapproval;

import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;

import com.acme.bank.audit.Change;
import com.acme.bank.audit.ChangeLog;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.AggregateRepository;

/**
 * What the part "Changes" of the case page of a loan request shows: every state the loan request
 * had, as the difference to the state before, with the person who caused it and the moment. It
 * only reads, so it needs no transaction of its own; the change log reads inside one.
 */
@org.springframework.stereotype.Service
public class CaseChangesService {

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private ChangeLog changeLog;

  /**
   * The changes of a loan request, the oldest first.
   *
   * @param loanRequestNumber The number of the loan request.
   * @return The changes.
   * @throws UnknownLoanRequestException If there is no such loan request.
   */
  public List<Change> of(
      final String loanRequestNumber) {

    if (!loanRequests.existsById(loanRequestNumber)) {
      throw new UnknownLoanRequestException(loanRequestNumber);
    }
    return changeLog.of(Aggregate.class, loanRequestNumber, LoanRequestChanges::describe);

  }

}
