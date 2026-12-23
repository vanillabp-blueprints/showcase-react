package com.acme.bank.testdriver.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * The documents are with the back office: the driver brings a loan request to the confirmed call
 * and waits until every document has its task "Check document".
 */
@Component
public class DocumentsBeingCheckedStep implements Step {

  @Autowired
  private CallCustomerConfirmedStep callCustomerConfirmed;

  @Autowired
  private LoanJourney journey;

  @Override
  public void run(
      final Scenario scenario) {

    callCustomerConfirmed.run(scenario);
    journey.awaitDocumentTasks(scenario, Applicant.JANE_ROE);

  }

}
