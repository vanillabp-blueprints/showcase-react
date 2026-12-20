package com.acme.bank.testdriver.loanapproval;

/**
 * The points of the process of the module a scenario can reach. Each state names the step which
 * finishes it. The steps come with the business slices which need them.
 */
public enum ProcessState {

  /** The module is up and answers through its API. Nothing waits for a person. */
  MODULE_READY(ModuleAnswersStep.class),

  /** An advisor requested a loan. The case has the status Requested and the advisor has to call. */
  LOAN_REQUESTED(LoanRequestedStep.class),

  /** The advisor called the customer, who agrees to the credit check. The documents go to the back office. */
  CALL_CUSTOMER_CONFIRMED(CallCustomerConfirmedStep.class),

  /**
   * The back office has one task "Check document" per document, all open at the same time. The
   * open user task of the state is one of them.
   */
  DOCUMENTS_BEING_CHECKED(DocumentsBeingCheckedStep.class),

  /** The back office rejected a document and asked for the missing one. The case waits for it. */
  WAITING_FOR_MISSING_DOCUMENTS(WaitingForMissingDocumentsStep.class),

  /** The agency never answers, so the credit check has the task "Rate customer manually" open. The case is the credit check. */
  MANUAL_RATING_OPEN(ManualRatingOpenStep.class),

  /** The risk class is HIGH and the task "Assess risk" is open. */
  RISK_ASSESSMENT_OPEN(RiskAssessmentOpenStep.class),

  /** The risk was assessed and the task "Approve loan" is open. */
  APPROVAL_OPEN(ApprovalOpenStep.class),

  /** A very large loan is approved and the partner banks are asked: the case is in "Get partner offer". */
  WAITING_FOR_PARTNER_BANKS(WaitingForPartnerBanksStep.class),

  /** Everything before the offer is done and the case waits for "Interest rates published". */
  WAITING_FOR_INTEREST_RATES(WaitingForInterestRatesStep.class),

  /** The customer signed and the task "Check contract" is open. */
  CHECK_CONTRACT_OPEN(CheckContractOpenStep.class),

  /** The contract copies are sent and the loan waits for the end of the withdrawal period. */
  WITHDRAWAL_PERIOD(WithdrawalPeriodStep.class),

  /** The loan is paid out. The state exists for the portfolio review of loan-maintenance, which reviews paid out loans. */
  LOAN_PAID_OUT(LoanPaidOutStep.class);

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
