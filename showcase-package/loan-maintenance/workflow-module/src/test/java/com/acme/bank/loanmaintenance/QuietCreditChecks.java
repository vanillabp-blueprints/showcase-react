package com.acme.bank.loanmaintenance;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicReference;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Component;

import com.acme.bank.interaction.CreditCheckAnswer;
import com.acme.bank.interaction.CreditCheckAnswers;
import com.acme.bank.interaction.CreditCheckAsked;
import com.acme.bank.interaction.CreditChecks;

/**
 * The side of loan-approval in the tests of this module alone: it takes the question for a credit
 * check and remembers it. By default it never answers, so a review of these tests waits at "Credit
 * check finished". A test which wants scores names them with {@link #answerWith}, and the stand-in
 * answers at once. The review which gets its scores from the real credit check is in the tests of
 * loan-approval, which runs both modules.
 */
@Component
public class QuietCreditChecks implements CreditChecks {

  private final List<CreditCheckAsked> asked = new CopyOnWriteArrayList<>();

  private final AtomicReference<Map<String, Integer>> scores = new AtomicReference<>(Map.of());

  /** The review of loan-maintenance. It is lazy, because the review holds this stand-in. */
  @Lazy
  @Autowired
  private CreditCheckAnswers answers;

  @Override
  public void request(
      final CreditCheckAsked question) {

    asked.add(question);
    final var score = scores
        .get()
        .get(question.customerNumber());
    if (score != null) {
      answers.finished(new CreditCheckAnswer(question.caseNumber(), question.loanAccountNumber(),
          question.customerNumber(), score));
    }

  }

  /**
   * From now on the stand-in answers every question about one of these customers with the score.
   *
   * @param scoreOfCustomer The score per customer number. Another customer gets no answer.
   */
  public void answerWith(
      final Map<String, Integer> scoreOfCustomer) {

    scores.set(Map.copyOf(scoreOfCustomer));

  }

  /** From now on the stand-in answers nothing. */
  public void staySilent() {

    scores.set(Map.of());

  }

  /**
   * The credit checks the module asked for.
   *
   * @return The questions, in the order they were asked.
   */
  public List<CreditCheckAsked> asked() {

    return List.copyOf(asked);

  }

}
