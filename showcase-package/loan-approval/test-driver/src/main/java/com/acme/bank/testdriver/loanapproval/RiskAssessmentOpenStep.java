package com.acme.bank.testdriver.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Mark Medium has the score 520, so a loan of 20,000.00 EUR is of the risk class HIGH and the
 * risk team has the task "Assess risk" open.
 */
@Component
public class RiskAssessmentOpenStep implements Step {

  @Autowired
  private DocumentsAcceptedStep documentsAccepted;

  @Autowired
  private LoanJourney journey;

  @Override
  public void run(
      final Scenario scenario) {

    documentsAccepted.run(scenario, Applicant.MARK_MEDIUM);
    journey.awaitRiskAssessment(scenario);

  }

}
