package com.acme.bank.testdriver.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * The withdrawal period is over, the next payout run paid the loan out, and the loan is in the
 * register of loan-maintenance. How long that takes depends on the durations of the application.
 */
@Component
public class LoanPaidOutStep implements Step {

  @Autowired
  private WithdrawalPeriodStep withdrawalPeriod;

  @Autowired
  private LoanJourney journey;

  @Override
  public void run(
      final Scenario scenario) {

    withdrawalPeriod.run(scenario);
    journey.awaitPayout(scenario);

  }

}
