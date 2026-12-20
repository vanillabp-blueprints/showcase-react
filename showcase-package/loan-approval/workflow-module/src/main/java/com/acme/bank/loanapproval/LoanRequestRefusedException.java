package com.acme.bank.loanapproval;

import java.util.List;

import lombok.Getter;

/**
 * The advisor typed something the bank does not accept. No loan request was created. The
 * exception names every wrong field, so the form can mark all of them at once.
 */
@Getter
public class LoanRequestRefusedException extends RuntimeException {

  private static final long serialVersionUID = 1L;

  /**
   * One wrong field.
   *
   * @param field The field of the form, for example {@code amount}.
   * @param code  What is wrong with it, for example {@code OUT_OF_RANGE}.
   */
  public record Problem(
      String field,
      String code) {
  }

  private final transient List<Problem> problems;

  public LoanRequestRefusedException(
      final List<Problem> problems) {

    super("The loan request is refused: " + problems);
    this.problems = problems;

  }

}
