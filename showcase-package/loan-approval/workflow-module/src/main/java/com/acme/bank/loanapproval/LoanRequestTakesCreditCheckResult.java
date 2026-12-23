package com.acme.bank.loanapproval;

import java.time.Clock;
import java.time.OffsetDateTime;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.loanapproval.creditcheck.AskingCase;
import com.acme.bank.loanapproval.creditcheck.FinishedCreditCheck;
import com.acme.bank.loanapproval.creditcheck.Asker;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;

import lombok.extern.slf4j.Slf4j;

/**
 * How a loan request takes the result of its credit check. The credit check calls it when it has
 * reported the score, and knows nothing else about the loan request.
 */
@Slf4j
@Component
@Transactional
public class LoanRequestTakesCreditCheckResult implements AskingCase {

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private Workflow workflow;

  @Autowired
  private Clock clock;

  @Override
  public Asker asker() {

    return Asker.LOAN_REQUEST;

  }

  /**
   * The loan request holds the score and goes on, once. A loan request which does not wait for
   * the result any more, for example because it ended, does nothing with it. The same holds
   * for a result which comes again.
   */
  @Override
  public void creditCheckFinished(
      final FinishedCreditCheck result) {

    final var loanRequestNumber = result.caseNumber();
    final var creditCheckNumber = result.creditCheckNumber();
    final var score = result.score();
    final var loanRequest = loanRequests
        .lockedById(loanRequestNumber)
        .orElse(null);
    if ((loanRequest == null)
        || (loanRequest.getStatus() != LoanRequestStatus.CREDIT_CHECK)
        || (loanRequest.getCreditScore() != null)
        || !creditCheckNumber.equals(loanRequest.getCreditCheckNumber())) {
      log.info("Loan request '{}' does not wait for the result of credit check '{}', so it does not use it",
          loanRequestNumber, creditCheckNumber);
      return;
    }

    loanRequest.setCreditScore(score);
    loanRequest.setCreditScoreReceivedAt(OffsetDateTime.now(clock));
    workflow.creditCheckFinished(loanRequest);

    log.info("Loan request '{}' got the score {} of credit check '{}'", loanRequestNumber, score, creditCheckNumber);

  }

}
