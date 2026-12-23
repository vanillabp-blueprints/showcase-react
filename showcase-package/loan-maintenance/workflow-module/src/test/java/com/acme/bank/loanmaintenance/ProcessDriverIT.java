package com.acme.bank.loanmaintenance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.processdriver.client.ProcessDriverApi;
import com.acme.bank.testdriver.loanmaintenance.ProcessDriver;
import com.acme.bank.testdriver.loanmaintenance.ProcessState;

@DisplayName("The process driver of loan-maintenance")
class ProcessDriverIT extends ScenarioTest {

  @Autowired
  private ProcessDriver driver;

  private final ProcessDriverApi processDriver = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create("http://localhost:" + PORT)))
      .build()
      .createClient(ProcessDriverApi.class);

  @Test
  void aCaseIsBroughtToTheFirstStateInJava() {

    final var scenario = driver.advanceTo(ProcessState.MODULE_READY);

    assertThat(scenario.getState()).isEqualTo(ProcessState.MODULE_READY);
    assertThat(scenario.openUserTaskId()).isEmpty();

  }

  @Test
  void theDevShellListsTheStatesAndBringsACaseToOneOfThem() {

    assertThat(processDriver.states()).containsExactly("MODULE_READY", "LOAN_AT_RISK");
    assertThat(processDriver.advanceTo("MODULE_READY").state()).isEqualTo("MODULE_READY");

  }

  @Test
  void anUnknownStateIsRefusedWithTheKnownStates() {

    assertThatThrownBy(() -> processDriver.advanceTo("NOWHERE"))
        .isInstanceOf(HttpClientErrorException.BadRequest.class)
        .hasMessageContaining("MODULE_READY");

  }

}
