package com.acme.bank.testdriver.loanmaintenance;

/**
 * The case did not reach the state. The message says which state and why.
 */
public class ProcessStateNotReachedException extends RuntimeException {

  private static final long serialVersionUID = 1L;

  public ProcessStateNotReachedException(
      final ProcessState state,
      final String reason) {

    super("The state " + state + " was not reached: " + reason);

  }

}
