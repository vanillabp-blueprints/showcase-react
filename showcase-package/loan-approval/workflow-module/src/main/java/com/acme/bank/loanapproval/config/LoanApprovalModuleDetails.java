package com.acme.bank.loanapproval.config;

import java.util.List;

import org.springframework.stereotype.Component;

import io.vanillabp.spi.cockpit.workflowmodules.WorkflowModuleDetailsProvider;

/**
 * Says who sees this workflow module in the Business Cockpit: everybody who has a task, a case
 * or a button of the module. The cockpit adapter asks this bean when the module registers, and
 * the cockpit lists the module only for users of these groups.
 *
 * <p>
 * {@code RISK_MANAGERS} work with this module because they look at credit checks. The buttons in
 * the header stay limited to their own groups.
 * </p>
 *
 * @see <a href=
 *      "https://github.com/vanillabp/business-cockpit/wiki/Security#who-sees-which-workflow-module">Who
 *      sees which workflow module</a>
 */
@Component
public class LoanApprovalModuleDetails implements WorkflowModuleDetailsProvider {

  @Override
  public String getWorkflowModuleId() {

    return LoanApprovalAutoConfiguration.WORKFLOW_MODULE_ID;

  }

  @Override
  public List<String> getAccessibleToGroups() {

    return List.of("ADVISORS", "TEAM_LEADS", "BACK_OFFICE", "RISK_TEAM", "APPROVERS", "RISK_MANAGERS");

  }

}
