package com.acme.bank.testdriver.loanmaintenance;

/**
 * The points of the process of the module a scenario can reach. Each state names the step which
 * finishes it. The steps come with the business slices which need them.
 */
public enum ProcessState {

  /** The module is up and answers through its API. Nothing waits for a person. */
  MODULE_READY(ModuleAnswersStep.class),

  /** A portfolio review of a paid out loan whose customer scores low now: the task "Assess loan at risk" is open. The case is the review. */
  LOAN_AT_RISK(LoanAtRiskStep.class);

  private final Class<? extends Step> finishedBy;

  ProcessState(
      final Class<? extends Step> finishedBy) {

    this.finishedBy = finishedBy;

  }

  /**
   * The step which finishes this state.
   *
   * @return The class of the step.
   */
  public Class<? extends Step> finishedBy() {

    return finishedBy;

  }

}
