package com.acme.bank.loanmaintenance;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;

import io.vanillabp.spi.cockpit.workflowmodules.WorkflowModuleDetailsProvider;

@DisplayName("The module loan-maintenance tells the cockpit who may see it")
class ModuleDetailsIT extends ScenarioTest {

  @Autowired
  private ApplicationContext context;

  @Test
  void theModuleBringsItsOwnDetailsProviderWithItsIdAndGroups() {

    final var providers = context.getBeansOfType(WorkflowModuleDetailsProvider.class).values();

    assertThat(providers).hasSize(1);
    final var provider = providers.iterator().next();
    assertThat(provider.getWorkflowModuleId()).isEqualTo("loan-maintenance");
    assertThat(provider.getAccessibleToGroups()).isNotEmpty();

  }

}
