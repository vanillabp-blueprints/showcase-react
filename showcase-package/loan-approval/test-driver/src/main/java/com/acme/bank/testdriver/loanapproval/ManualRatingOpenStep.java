package com.acme.bank.testdriver.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * The agency never answers Paula Slow, so after its waiting time the credit check of her loan
 * request waits for the risk team to rate her. The case of the scenario is the credit check.
 */
@Component
public class ManualRatingOpenStep implements Step {

  @Autowired
  private DocumentsAcceptedStep documentsAccepted;

  @Autowired
  private LoanJourney journey;

  @Override
  public void run(
      final Scenario scenario) {

    documentsAccepted.run(scenario, Applicant.PAULA_SLOW);
    journey.awaitManualRating(scenario);

  }

}
