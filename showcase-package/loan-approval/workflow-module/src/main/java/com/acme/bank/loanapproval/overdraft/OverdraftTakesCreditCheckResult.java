package com.acme.bank.loanapproval.overdraft;

import java.time.Clock;
import java.time.OffsetDateTime;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.loanapproval.creditcheck.Asker;
import com.acme.bank.loanapproval.creditcheck.AskingCase;
import com.acme.bank.loanapproval.creditcheck.FinishedCreditCheck;

import lombok.extern.slf4j.Slf4j;

/**
 * How an overdraft request takes the result of its credit check. The credit check calls it when it
 * has reported the score, and knows nothing else about the overdraft request.
 */
@Slf4j
@Component
@Transactional
public class OverdraftTakesCreditCheckResult implements AskingCase {

  @Autowired
  private OverdraftRequestRepository overdraftRequests;

  @Autowired
  private OverdraftWorkflow workflow;

  @Autowired
  private Clock clock;

  @Override
  public Asker asker() {

    return Asker.OVERDRAFT_REQUEST;

  }

  /**
   * The overdraft request holds the score and goes on, once. A request which does not wait for the
   * result any more does nothing with it. The same holds for a result which comes again.
   */
  @Override
  public void creditCheckFinished(
      final FinishedCreditCheck result) {

    final var overdraftRequestNumber = result.caseNumber();
    final var creditCheckNumber = result.creditCheckNumber();
    final var score = result.score();
    final var overdraftRequest = overdraftRequests
        .lockedById(overdraftRequestNumber)
        .orElse(null);
    if ((overdraftRequest == null)
        || (overdraftRequest.getStatus() != OverdraftStatus.CREDIT_CHECK)
        || (overdraftRequest.getCreditScore() != null)
        || !creditCheckNumber.equals(overdraftRequest.getCreditCheckNumber())) {
      log.info("Overdraft request '{}' does not wait for the result of credit check '{}', so it does not use it",
          overdraftRequestNumber, creditCheckNumber);
      return;
    }

    overdraftRequest.setCreditScore(score);
    overdraftRequest.setCreditScoreReceivedAt(OffsetDateTime.now(clock));
    workflow.creditCheckFinished(overdraftRequest);

    log.info("Overdraft request '{}' got the score {} of credit check '{}'", overdraftRequestNumber, score,
        creditCheckNumber);

  }

}
