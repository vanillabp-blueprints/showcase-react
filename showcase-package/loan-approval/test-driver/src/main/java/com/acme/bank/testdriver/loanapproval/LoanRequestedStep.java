package com.acme.bank.testdriver.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * An advisor requested a loan: Jane Roe asks for 25,000.00 EUR over 60 months and handed in all
 * documents the loan needs. The advisor is the user who calls the driver, or alice. The user task
 * "Call customer" is the one thing which waits for a person then.
 */
@Component
public class LoanRequestedStep implements Step {

  @Autowired
  private LoanJourney journey;

  @Override
  public void run(
      final Scenario scenario) {

    journey.requestLoan(scenario, Applicant.JANE_ROE);

  }

}
