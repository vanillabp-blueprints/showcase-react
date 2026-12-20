package com.acme.bank.testdriver.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.acme.bank.loanapproval.api.client.LoanApprovalApi;

/**
 * Finds the user task "Call customer" which waits for the advisor. The BPMS opens it a moment
 * after the loan request was made, so the driver asks the API of the module until the task is
 * there.
 */
@Component
public class OpenCall {

  @Autowired
  private LoanApprovalApi loanApproval;

  @Autowired
  private Waiting waiting;

  /**
   * Waits for the open task of the loan request of the scenario.
   *
   * @param scenario The scenario, which knows the number of the loan request.
   * @return The id of the user task.
   * @throws ProcessStateNotReachedException If no task opens within the timeout of the driver.
   */
  String awaitTaskOf(
      final Scenario scenario) {

    return waiting.until(
        scenario,
        "the user task 'Call customer'",
        () -> loanApproval
            .openCallCustomer(scenario.getCaseId())
            .taskId(),
        taskId -> taskId != null);

  }

}
