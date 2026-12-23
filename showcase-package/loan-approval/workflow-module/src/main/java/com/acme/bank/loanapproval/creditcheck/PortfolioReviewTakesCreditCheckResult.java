package com.acme.bank.loanapproval.creditcheck;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.interaction.CreditCheckAnswer;
import com.acme.bank.interaction.CreditCheckAnswers;

import lombok.extern.slf4j.Slf4j;

/**
 * How a portfolio review takes the result of its credit check. The credit check calls it when it
 * has reported the score. The review lives in {@code loan-maintenance}, so the score goes over the
 * interface of interaction-api and nothing else of the review is known here.
 */
@Slf4j
@Component
@Transactional
public class PortfolioReviewTakesCreditCheckResult implements AskingCase {

  /**
   * The review of loan-maintenance. It is lazy, because the review asks for credit checks through
   * {@link CreditCheckService}, which holds this class: a cycle at start which no call ever follows.
   */
  @Lazy
  @Autowired
  private CreditCheckAnswers answers;

  @Override
  public Asker asker() {

    return Asker.PORTFOLIO_REVIEW;

  }

  @Override
  public void creditCheckFinished(
      final FinishedCreditCheck result) {

    answers.finished(new CreditCheckAnswer(result.caseNumber(), result.caseItem(), result.customerNumber(),
        result.score()));

    log.info("Portfolio review '{}' was told the score {} of credit check '{}' for loan '{}'", result.caseNumber(),
        result.score(), result.creditCheckNumber(), result.caseItem());

  }

}
