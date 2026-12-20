package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.loanapproval.StoredLoanRequests.StoredTask;
import com.acme.bank.loanapproval.api.client.LoanApprovalApi;
import com.acme.bank.loanapproval.api.client.model.CallCustomerInput;
import com.acme.bank.loanapproval.api.client.model.ChangeAdvisorInput;
import com.acme.bank.loanapproval.api.client.model.DocumentHandedIn;
import com.acme.bank.loanapproval.api.client.model.DocumentType;
import com.acme.bank.loanapproval.api.client.model.LoanRequest;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.usertask.CallCustomerTaskData;

import io.vanillabp.cockpit.devshell.simulator.api.client.SimulatorApi;
import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("A team lead hands the case to another advisor")
class ChangeAdvisorIT extends ScenarioTest {

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private PlatformTransactionManager transactionManager;

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  private StoredLoanRequests stored;

  private final SimulatorApi cockpitReports = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(SimulatorApi.class);

  private static LoanApprovalApi as(
      final String user) {

    return CockpitUsers.callingAs(user, PORT);

  }

  private StoredLoanRequests stored() {

    if (stored == null) {
      stored = new StoredLoanRequests(loanRequests, transactionManager);
    }
    return stored;

  }

  /** The loan request of customer C-100001, whose advisor is alice. */
  private String requestedByAlice() {

    return as("alice")
        .requestLoan(new LoanRequest(
            "alice",
            "C-100001",
            new BigDecimal("25000.00"),
            60,
            "A new kitchen",
            List.of(new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-1001"))))
        .loanRequestNumber();

  }

  private String openCallOf(
      final String number) {

    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> stored()
            .tasksOf(number)
            .stream()
            .anyMatch(StoredTask::open));
    return stored()
        .tasksOf(number)
        .stream()
        .filter(StoredTask::open)
        .findFirst()
        .orElseThrow()
        .taskId();

  }

  private Map<String, Object> awaitReport(
      final String taskId,
      final Predicate<Map<String, Object>> condition) {

    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> lastReportOf(taskId), report -> (report != null) && condition.test(report));
    return lastReportOf(taskId);

  }

  private Map<String, Object> lastReportOf(
      final String taskId) {

    try {
      return cockpitReports
          .getLastReportOfUserTask(taskId)
          .getBody();
    } catch (HttpClientErrorException.NotFound notReportedYet) {
      return null;
    }

  }

  @Test
  @DisplayName("AC-06 lea changes the advisor to erin: the old call is closed and a new call is assigned to erin")
  void theOldCallIsClosedAndANewCallGoesToTheNewAdvisor() {

    final var number = requestedByAlice();
    final var oldTask = openCallOf(number);

    as("lea").changeAdvisor(number, new ChangeAdvisorInput("erin"));

    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> stored()
            .tasksOf(number)
            .stream()
            .filter(StoredTask::open)
            .anyMatch(task -> !task
                .taskId()
                .equals(oldTask)));
    final var closed = stored()
        .taskOf(number, oldTask)
        .orElseThrow();
    assertThat(closed.open()).isFalse();
    assertThat(closed.canceled()).as("the process took the old call away, nobody completed it").isTrue();
    final var newTask = stored()
        .tasksOf(number)
        .stream()
        .filter(StoredTask::open)
        .findFirst()
        .orElseThrow();
    assertThat(newTask.data()).isEqualTo(CallCustomerTaskData.empty());
    final var report = awaitReport(newTask.taskId(), found -> found.get("assignee") != null);
    assertThat(report).containsEntry("assignee", "erin");

  }

  @Test
  @DisplayName("AC-06 lea is recorded as the person who caused the change, for the case and for the new call")
  void theTeamLeadIsRecordedAsTheCause() {

    final var number = requestedByAlice();
    final var oldTask = openCallOf(number);

    as("lea").changeAdvisor(number, new ChangeAdvisorInput("erin"));

    final var advisorChanged = awaitAggregate(loanRequests, number, found -> "erin".equals(found.getAdvisor()));
    assertThat(advisorChanged.getLastActionBy()).isEqualTo("lea");
    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> stored()
            .tasksOf(number)
            .stream()
            .anyMatch(task -> task.open() && !task
                .taskId()
                .equals(oldTask)));
    final var newTask = stored()
        .tasksOf(number)
        .stream()
        .filter(StoredTask::open)
        .findFirst()
        .orElseThrow();
    final var report = awaitReport(newTask.taskId(), found -> found.get("initiator") != null);
    assertThat(report)
        .containsEntry("assignee", "erin")
        .containsEntry("initiator", "lea");

  }

  @Test
  @DisplayName("AC-06 the case list shows the new advisor")
  void theCaseListShowsTheNewAdvisor() {

    final var number = requestedByAlice();
    openCallOf(number);

    as("lea").changeAdvisor(number, new ChangeAdvisorInput("erin"));

    final var shown = CockpitCases.awaitCase(cockpit, number, workflow -> "erin".equals(workflow
        .getDetails()
        .get("advisor")));
    assertThat(shown.getEndedAt()).as("the case goes on").isNull();

  }

  @Test
  @DisplayName("11.5 only team leads change the advisor, and nothing changes for anybody else")
  void onlyTeamLeadsChangeTheAdvisor() {

    final var number = requestedByAlice();
    openCallOf(number);

    for (final var user : new String[] { "alice", "erin", "john", "bob", "frank" }) {
      assertThatThrownBy(() -> as(user).changeAdvisor(number, new ChangeAdvisorInput("erin")))
          .as("as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
    }
    assertThatThrownBy(() -> CockpitUsers
        .callingAs(null, PORT)
        .changeAdvisor(number, new ChangeAdvisorInput("erin"))).isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThat(awaitAggregate(loanRequests, number, found -> found.getAdvisor() != null).getAdvisor()).isEqualTo("alice");

  }

  @Test
  @DisplayName("11.5 a missing advisor and the advisor the case has already are refused, a loan request which does not exist is not found")
  void refusesWhatIsNoChange() {

    final var number = requestedByAlice();
    final var taskId = openCallOf(number);

    for (final var advisor : new String[] { "", "   ", "alice" }) {
      assertThatThrownBy(() -> as("lea").changeAdvisor(number, new ChangeAdvisorInput(advisor)))
          .as("advisor '%s'", advisor)
          .isInstanceOf(HttpClientErrorException.BadRequest.class);
    }
    assertThatThrownBy(() -> as("lea").changeAdvisor("LR-0000-000000", new ChangeAdvisorInput("erin")))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    assertThat(stored()
        .taskOf(number, taskId)
        .orElseThrow()
        .open()).as("the call is still the one of alice").isTrue();

  }

  @Test
  @DisplayName("11.5 without an open call the case gets the new advisor and no new call opens")
  void withoutAnOpenCallOnlyTheAdvisorChanges() {

    final var number = requestedByAlice();
    final var taskId = openCallOf(number);
    as("alice").completeCallCustomer(number, taskId, new CallCustomerInput(true));
    awaitAggregate(loanRequests, number, found -> found.getCreditCheckConsent() != null);

    as("lea").changeAdvisor(number, new ChangeAdvisorInput("erin"));

    final var changed = awaitAggregate(loanRequests, number, found -> "erin".equals(found.getAdvisor()));
    assertThat(changed.getLastActionBy()).isEqualTo("lea");
    assertThat(stored()
        .tasksOf(number)
        .stream()
        .filter(task -> task.data() instanceof CallCustomerTaskData)).hasSize(1);

  }

  @Test
  @DisplayName("11.5 a case which has ended refuses the change with 409")
  void aCaseWhichEndedRefusesTheChange() {

    final var number = requestedByAlice();
    openCallOf(number);
    new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
      final var loanRequest = loanRequests
          .findById(number)
          .orElseThrow();
      loanRequest.setStatus(LoanRequestStatus.PAID_OUT);
      loanRequests.save(loanRequest);
    });

    assertThatThrownBy(() -> as("lea").changeAdvisor(number, new ChangeAdvisorInput("erin")))
        .isInstanceOf(HttpClientErrorException.Conflict.class);

  }

  @Test
  @DisplayName("11.5 the case page reads the loan request and shows Change advisor to team leads only, while the case is open")
  void theCaseForThePageNamesTheActionsOfTheUser() {

    final var number = requestedByAlice();
    openCallOf(number);

    final var forLea = as("lea").getLoanRequestCase(number);
    assertThat(forLea.loanRequestNumber()).isEqualTo(number);
    assertThat(forLea.customerName()).isEqualTo("Jane Roe");
    assertThat(forLea.customerNumber()).isEqualTo("C-100001");
    assertThat(forLea.customerPhone()).isNotBlank();
    assertThat(forLea.advisor()).isEqualTo("alice");
    assertThat(forLea.amount()).isEqualByComparingTo("25000.00");
    assertThat(forLea.termMonths()).isEqualTo(60);
    assertThat(forLea.purpose()).isEqualTo("A new kitchen");
    assertThat(forLea.status().en()).isEqualTo("Requested");
    assertThat(forLea.status().de()).isEqualTo("Angefragt");
    assertThat(forLea.promisedAnswerDate()).isNotNull();
    assertThat(forLea.allowedActions())
        .extracting(action -> action.getValue())
        .containsExactly("CHANGE_ADVISOR", "WITHDRAW_LOAN_REQUEST");
    assertThat(as("alice")
        .getLoanRequestCase(number)
        .allowedActions())
            .extracting(action -> action.getValue())
            .containsExactly("WITHDRAW_LOAN_REQUEST");
    assertThatThrownBy(() -> as("john").getLoanRequestCase(number)).isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThatThrownBy(() -> as("lea").getLoanRequestCase("LR-0000-000000")).isInstanceOf(HttpClientErrorException.NotFound.class);

  }

}
