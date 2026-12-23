package com.acme.bank.testdriver.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * The back office checked the contract, the copies are sent, and the loan waits for the end of the
 * withdrawal period.
 */
@Component
public class WithdrawalPeriodStep implements Step {

  @Autowired
  private CheckContractOpenStep checkContractOpen;

  @Autowired
  private LoanJourney journey;

  @Override
  public void run(
      final Scenario scenario) {

    checkContractOpen.run(scenario);
    journey.checkContract(scenario);
    journey.awaitWithdrawalPeriod(scenario);

  }

}
