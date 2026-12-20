package com.acme.bank.loanapproval;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;

import io.vanillabp.spi.cockpit.workflowmodules.WorkflowModuleDetailsProvider;

@DisplayName("The module loan-approval tells the cockpit who may see it")
class ModuleDetailsIT extends ScenarioTest {

  @Autowired
  private ApplicationContext context;

  @Test
  void theModuleBringsItsOwnDetailsProviderWithItsIdAndGroups() {

    final var providers = context.getBeansOfType(WorkflowModuleDetailsProvider.class).values();

    // The register of loan-maintenance runs beside this module in the tests, so each module has its own provider.
    final var ownProviders = providers
        .stream()
        .filter(found -> "loan-approval".equals(found.getWorkflowModuleId()))
        .toList();
    assertThat(ownProviders).hasSize(1);
    final var provider = ownProviders.get(0);
    assertThat(provider.getAccessibleToGroups()).isNotEmpty();

  }

}
