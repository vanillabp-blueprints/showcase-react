package com.acme.bank.testdriver.loanmaintenance;

/**
 * One thing that happens on the way to a state, done through the API of the module. A step is
 * named after what is true when it is done.
 */
public interface Step {

  /**
   * Does the step and waits until the API shows its result.
   *
   * @param scenario Where the case is; the step records what it learned.
   */
  void run(
      Scenario scenario);

}
