package com.acme.bank.application;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("A person logs in at Keycloak and sees the modules of the groups")
class ALoginIT extends CockpitApplicationIT {

  @Test
  void aliceIsAnAdvisorAndSeesLoanApprovalOnly() {

    awaitModulesListedFor("alice", "loan-approval");

  }

  @Test
  void graceIsARiskManagerAndSeesBothModules() {

    awaitModulesListedFor("grace", "loan-approval", "loan-maintenance");

  }

  @Test
  void bobIsOnTheRiskTeamAndSeesBothModules() {

    awaitModulesListedFor("bob", "loan-approval", "loan-maintenance");

  }

  @Test
  void johnHasNoGroupAndSeesNoModuleAtAll() {

    awaitModulesListedFor("grace", "loan-approval", "loan-maintenance");
    assertThat(modulesListedFor("john")).isEmpty();

  }

}
