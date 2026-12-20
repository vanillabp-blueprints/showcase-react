package com.acme.bank.testdriver.loanmaintenance;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.acme.bank.loanmaintenance.api.client.LoanMaintenanceApi;

/**
 * The module is up: its status answers with its own id.
 */
@Component
public class ModuleAnswersStep implements Step {

  @Autowired
  private LoanMaintenanceApi loanApproval;

  @Override
  public void run(
      final Scenario scenario) {

    final var status = loanApproval.status();
    if (!"loan-maintenance".equals(status.moduleId())) {
      throw new ProcessStateNotReachedException(
          ProcessState.MODULE_READY,
          "The module at the configured address calls itself '" + status.moduleId() + "'");
    }

  }

}
