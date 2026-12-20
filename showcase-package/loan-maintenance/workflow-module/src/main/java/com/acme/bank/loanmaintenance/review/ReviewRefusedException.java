package com.acme.bank.loanmaintenance.review;

import java.util.List;

import lombok.Getter;

/**
 * The risk manager typed something the bank does not accept, or pressed the button while a
 * requested review runs. No review was created. The exception names every wrong field, so the
 * dialog can mark all of them at once.
 */
@Getter
public class ReviewRefusedException extends RuntimeException {

  private static final long serialVersionUID = 1L;

  /**
   * One wrong field.
   *
   * @param field The field of the dialog, for example {@code reason}.
   * @param code  What is wrong with it, for example {@code TOO_LONG}.
   */
  public record Problem(
      String field,
      String code) {
  }

  private final transient List<Problem> problems;

  public ReviewRefusedException(
      final List<Problem> problems) {

    super("The portfolio review is refused: " + problems);
    this.problems = problems;

  }

}
