package com.acme.bank.testdriver.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * The back office rejected a document and asked for the missing one: the case waits for it, and
 * the closing letter follows after the deadline.
 */
@Component
public class WaitingForMissingDocumentsStep implements Step {

  @Autowired
  private DocumentsBeingCheckedStep documentsBeingChecked;

  @Autowired
  private LoanJourney journey;

  @Override
  public void run(
      final Scenario scenario) {

    documentsBeingChecked.run(scenario);
    journey.checkDocuments(scenario, true);
    journey.awaitStatus(scenario, "Waiting for documents");

  }

}
