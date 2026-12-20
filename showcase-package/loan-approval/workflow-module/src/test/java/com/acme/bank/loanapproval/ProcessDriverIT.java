package com.acme.bank.loanapproval;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.processdriver.client.ProcessDriverApi;
import com.acme.bank.testdriver.loanapproval.ProcessDriver;
import com.acme.bank.testdriver.loanapproval.ProcessState;

@DisplayName("The process driver of loan-approval")
class ProcessDriverIT extends ScenarioTest {

  @Autowired
  private ProcessDriver driver;

  @Autowired
  private AggregateRepository loanRequests;

  /** The dev shell calls the driver with the cookie of the user who works in it: alice. */
  private final ProcessDriverApi processDriver = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient
          .builder()
          .baseUrl("http://localhost:" + PORT)
          .defaultHeader(HttpHeaders.COOKIE, CockpitUsers.cookieOf("alice"))
          .build()))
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

    assertThat(processDriver.states()).startsWith("MODULE_READY", "LOAN_REQUESTED", "CALL_CUSTOMER_CONFIRMED", "DOCUMENTS_BEING_CHECKED");
    assertThat(processDriver.advanceTo("MODULE_READY").state()).isEqualTo("MODULE_READY");

  }

  @Test
  void aNewLoanRequestIsBroughtToTheStateRequested() {

    final var reached = processDriver.advanceTo("LOAN_REQUESTED");

    assertThat(reached.state()).isEqualTo("LOAN_REQUESTED");
    assertThat(reached.caseId()).matches("LR-[0-9]{4}-[0-9]{6}");
    assertThat(reached.userTaskId()).as("the call waits for the advisor").isNotBlank();

  }

  @Test
  void aCaseIsBroughtToTheConfirmedCallInJava() {

    final var scenario = driver.advanceTo(ProcessState.CALL_CUSTOMER_CONFIRMED, CockpitUsers.cookieOf("alice"));

    assertThat(scenario.getState()).isEqualTo(ProcessState.CALL_CUSTOMER_CONFIRMED);
    assertThat(scenario.openUserTaskId()).isEmpty();
    final var loanRequest = awaitAggregate(loanRequests, scenario.getCaseId(), found -> found.getCreditCheckConsent() != null);
    assertThat(loanRequest.getCreditCheckConsent()).isTrue();

  }

  @Test
  void aCaseIsBroughtToTheStateWhereEveryDocumentHasATaskInJava() {

    final var scenario = driver.advanceTo(ProcessState.DOCUMENTS_BEING_CHECKED, CockpitUsers.cookieOf("alice"));

    assertThat(scenario.getState()).isEqualTo(ProcessState.DOCUMENTS_BEING_CHECKED);
    assertThat(scenario.openUserTaskId()).as("one of the tasks Check document").isPresent();
    assertThat(CockpitUsers
        .callingAs("frank", PORT)
        .openCheckDocuments(scenario.getCaseId())).hasSize(3);

  }

  @Test
  void theDevShellBringsACaseToTheStateWhereEveryDocumentHasATask() {

    final var reached = processDriver.advanceTo("DOCUMENTS_BEING_CHECKED");

    assertThat(reached.state()).isEqualTo("DOCUMENTS_BEING_CHECKED");
    assertThat(reached.caseId()).matches("LR-[0-9]{4}-[0-9]{6}");
    assertThat(reached.userTaskId()).isNotBlank();

  }

  @Test
  void theDriverPlaysTheUserOfTheLoginAndNobodyElse() {

    assertThatThrownBy(() -> driver.advanceTo(ProcessState.LOAN_REQUESTED, CockpitUsers.cookieOf("john")))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);

  }

  @Test
  void anUnknownStateIsRefusedWithTheKnownStates() {

    assertThatThrownBy(() -> processDriver.advanceTo("NOWHERE"))
        .isInstanceOf(HttpClientErrorException.BadRequest.class)
        .hasMessageContaining("MODULE_READY");

  }

}
