package com.acme.bank.testdriver.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Treasury publishes the rates, the offer goes out, Jane Roe signs at once, and the back office
 * has the task "Check contract" open.
 */
@Component
public class CheckContractOpenStep implements Step {

  @Autowired
  private WaitingForInterestRatesStep waitingForInterestRates;

  @Autowired
  private LoanJourney journey;

  @Override
  public void run(
      final Scenario scenario) {

    waitingForInterestRates.run(scenario);
    journey.publishInterestRates(scenario);
    journey.awaitContractCheck(scenario);

  }

}
