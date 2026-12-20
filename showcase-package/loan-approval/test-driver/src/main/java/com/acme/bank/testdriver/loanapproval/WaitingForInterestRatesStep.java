package com.acme.bank.testdriver.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Jane Roe has a LOW risk loan and nothing to assess, so the case goes on to the offer and waits
 * until treasury publishes the interest rates.
 */
@Component
public class WaitingForInterestRatesStep implements Step {

  @Autowired
  private DocumentsAcceptedStep documentsAccepted;

  @Autowired
  private LoanJourney journey;

  @Override
  public void run(
      final Scenario scenario) {

    documentsAccepted.run(scenario, Applicant.JANE_ROE);
    journey.awaitStatus(scenario, "Waiting for interest rates");

  }

}
