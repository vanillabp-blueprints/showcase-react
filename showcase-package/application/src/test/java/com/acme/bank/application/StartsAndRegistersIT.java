package com.acme.bank.application;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("The application starts and registers both workflow modules at the cockpit")
class StartsAndRegistersIT extends CockpitApplicationIT {

  @Test
  void bothModulesAreListedForSomebodyWhoMayUseThemBoth() {

    awaitModulesListedFor("grace", "loan-approval", "loan-maintenance");

  }

}
