package com.acme.bank.testdriver.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * A loan request of the customer is requested, the call is confirmed and the back office accepted
 * every document: the credit check starts. Every demo point after the documents begins here, so it
 * is no state of its own and takes the customer as an argument.
 */
@Component
public class DocumentsAcceptedStep {

  @Autowired
  private LoanJourney journey;

  /**
   * Runs the stages of the advisor and the back office.
   *
   * @param scenario  Where the case is.
   * @param applicant The customer and the loan.
   */
  void run(
      final Scenario scenario,
      final Applicant applicant) {

    journey.requestLoan(scenario, applicant);
    journey.confirmCall(scenario);
    journey.awaitDocumentTasks(scenario, applicant);
    journey.checkDocuments(scenario, false);

  }

}
