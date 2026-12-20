package com.acme.bank.testdriver.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Jane Roe asks for 150,000.00 EUR, a very large loan. The risk team assesses it, an approver
 * approves it, and the partner banks are asked. The partner bank South answers only after a
 * reminder, so the case waits.
 */
@Component
public class WaitingForPartnerBanksStep implements Step {

  @Autowired
  private DocumentsAcceptedStep documentsAccepted;

  @Autowired
  private LoanJourney journey;

  @Override
  public void run(
      final Scenario scenario) {

    documentsAccepted.run(scenario, Applicant.JANE_ROE_VERY_LARGE);
    journey.assessRisk(scenario);
    journey.approve(scenario);
    journey.awaitStatus(scenario, "Waiting for partner banks");

  }

}
