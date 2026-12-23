package com.acme.bank.testdriver.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * The risk team assessed the loan of Mark Medium and an approver has the task "Approve loan" open.
 */
@Component
public class ApprovalOpenStep implements Step {

  @Autowired
  private DocumentsAcceptedStep documentsAccepted;

  @Autowired
  private LoanJourney journey;

  @Override
  public void run(
      final Scenario scenario) {

    documentsAccepted.run(scenario, Applicant.MARK_MEDIUM);
    journey.assessRisk(scenario);
    journey.awaitApproval(scenario);

  }

}
