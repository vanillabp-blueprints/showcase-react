package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.loanapproval.StoredLoanRequests.StoredTask;
import com.acme.bank.loanapproval.api.client.LoanApprovalApi;
import com.acme.bank.loanapproval.api.client.model.CallCustomerInput;
import com.acme.bank.loanapproval.api.client.model.DocumentHandedIn;
import com.acme.bank.loanapproval.api.client.model.DocumentType;
import com.acme.bank.loanapproval.api.client.model.LoanRequest;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.usertask.CallCustomerTaskData;

import io.vanillabp.cockpit.devshell.simulator.api.client.SimulatorApi;
import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("The advisor calls the customer and confirms")
class CallCustomerIT extends ScenarioTest {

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

  private LoanApprovalApi as(
      final String user) {

    return CockpitUsers.callingAs(user, PORT);

  }

  private StoredLoanRequests stored() {

    if (stored == null) {
      stored = new StoredLoanRequests(loanRequests, transactionManager);
    }
    return stored;

  }

  /** Alice requests 25,000.00 EUR over 60 months for the customer, as in AC-01. */
  private String requestedBy(
      final String user,
      final String customerNumber) {

    return as(user)
        .requestLoan(new LoanRequest(
            user,
            customerNumber,
            new BigDecimal("25000.00"),
            60,
            "A new kitchen",
            List.of(new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-1001"))))
        .loanRequestNumber();

  }

  private String openCallOf(
      final String loanRequestNumber) {

    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> stored()
            .tasksOf(loanRequestNumber)
            .stream()
            .anyMatch(StoredTask::open));
    return stored()
        .tasksOf(loanRequestNumber)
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
        .until(() -> lastReportOf(taskId), report -> report != null && condition.test(report));
    return lastReportOf(taskId);

  }

  private Map<String, Object> lastReportOf(
      final String taskId) {

    try {
      return cockpitReports
          .getLastReportOfUserTask(taskId)
          .getBody();
    } catch (HttpClientErrorException.NotFound e) {
      return null;
    }

  }

  @Test
  @DisplayName("AC-01 the call is a task of the advisor, due one day after the request, titled for the customer")
  void callIsATaskOfTheAdvisorDueOneDayLater() {

    final var number = requestedBy("alice", "C-100001");
    final var taskId = openCallOf(number);

    final var report = awaitReport(taskId, found -> found.get("title") != null);

    assertThat(report)
        .containsEntry("assignee", "alice")
        .containsEntry("candidateGroups", List.of("ADVISORS"))
        .containsEntry("notificationDelivery", "USER_CONFIG")
        .containsEntry("title", Map.of(
            "en", "Call Jane Roe about 25,000.00 EUR",
            "de", "Jane Roe wegen 25.000,00 EUR anrufen"));
    final var requestedAt = loanRequests
        .findById(number)
        .orElseThrow()
        .getRequestedAt();
    assertThat(OffsetDateTime.parse((String) report.get("dueDate")))
        .isCloseTo(requestedAt.plusDays(1), within(1, ChronoUnit.SECONDS));
    assertThat(stored()
        .taskOf(number, taskId)
        .orElseThrow()
        .data()).isEqualTo(CallCustomerTaskData.empty());

  }

  @Test
  @DisplayName("AC-01 the columns of the task list show customer, amount, advisor and the promised answer date")
  void columnsOfTheTaskListShowTheCase() {

    final var number = requestedBy("alice", "C-100001");
    final var report = awaitReport(openCallOf(number), found -> found.get("details") != null);

    @SuppressWarnings("unchecked")
    final var details = (Map<String, Object>) report.get("details");
    assertThat(details)
        .containsEntry("customer", "Jane Roe")
        .containsEntry("amount", Map.of("en", "25,000.00 EUR", "de", "25.000,00 EUR"))
        .containsEntry("advisor", "alice")
        .containsEntry("promisedAnswerDate", LocalDate.now().plusDays(5).toString());

  }

  @Test
  @DisplayName("AC-03 the cockpit does not notify alice about the call of the loan request she made herself")
  void requesterIsTheInitiatorSoTheCockpitDoesNotNotifyHer() {

    final var number = requestedBy("alice", "C-100001");

    final var report = awaitReport(openCallOf(number), found -> found.get("initiator") != null);

    assertThat(report)
        .containsEntry("assignee", "alice")
        .containsEntry("initiator", "alice");

  }

  @Test
  @DisplayName("AC-03 the advisor of the customer is told when a colleague made the request")
  void advisorOfTheCustomerIsNotTheInitiatorWhenAColleagueRequested() {

    final var number = requestedBy("alice", "C-100007");

    final var report = awaitReport(openCallOf(number), found -> found.get("initiator") != null);

    assertThat(report)
        .containsEntry("assignee", "erin")
        .containsEntry("initiator", "alice");

  }

  @Test
  @DisplayName("AC-01 the form shows the case data to read and the attempts so far")
  void formShowsTheCaseData() {

    final var number = requestedBy("alice", "C-100001");
    final var taskId = openCallOf(number);

    final var form = as("alice").getCallCustomerForm(number, taskId);

    assertThat(form.loanRequestNumber()).isEqualTo(number);
    assertThat(form.customerName()).isEqualTo("Jane Roe");
    assertThat(form.customerPhone()).isNotBlank();
    assertThat(form.customerPreferredLanguage()).isIn("en", "de");
    assertThat(form.amount()).isEqualByComparingTo("25000.00");
    assertThat(form.termMonths()).isEqualTo(60);
    assertThat(form.purpose()).isEqualTo("A new kitchen");
    assertThat(form.promisedAnswerDate()).isEqualTo(LocalDate.now().plusDays(5));
    assertThat(form.attempts()).isZero();
    assertThat(form.creditCheckConsent()).isFalse();

  }

  @Test
  @DisplayName("AC-01 a draft stays with the task and is not part of the case")
  void draftStaysWithTheTask() {

    final var number = requestedBy("alice", "C-100001");
    final var taskId = openCallOf(number);

    as("alice").saveCallCustomerDraft(number, taskId, new CallCustomerInput(true));

    assertThat(as("alice").getCallCustomerForm(number, taskId).creditCheckConsent()).isTrue();
    assertThat(stored()
        .taskOf(number, taskId)
        .orElseThrow()
        .data()).isEqualTo(new CallCustomerTaskData(0, true, null));
    assertThat(loanRequests
        .findById(number)
        .orElseThrow()
        .getCreditCheckConsent()).isNull();

  }

  @Test
  @DisplayName("AC-01 without the consent of the customer the task stays open")
  void withoutConsentTheTaskStaysOpen() {

    final var number = requestedBy("alice", "C-100001");
    final var taskId = openCallOf(number);

    assertThatThrownBy(() -> as("alice").completeCallCustomer(number, taskId, new CallCustomerInput(false)))
        .isInstanceOfSatisfying(HttpClientErrorException.BadRequest.class, refused -> assertThat(
            refused.getResponseBodyAsString())
                .contains("\"field\":\"creditCheckConsent\"")
                .contains("\"code\":\"MISSING\""));

    assertThat(stored()
        .taskOf(number, taskId)
        .orElseThrow()
        .open()).isTrue();

  }

  @Test
  @DisplayName("AC-01 Customer confirmed completes the task, keeps the consent and hands the documents to the back office")
  void customerConfirmedCompletesTheTask() {

    final var number = requestedBy("alice", "C-100001");
    final var taskId = openCallOf(number);

    as("alice").completeCallCustomer(number, taskId, new CallCustomerInput(true));

    final var loanRequest = awaitAggregate(loanRequests, number, found -> found.getCreditCheckConsent() != null);
    assertThat(loanRequest.getCreditCheckConsent()).isTrue();
    assertThat(loanRequest.getLastActionBy()).isEqualTo("alice");
    final var task = stored()
        .taskOf(number, taskId)
        .orElseThrow();
    assertThat(task.open()).isFalse();
    assertThat(task.canceled()).isFalse();
    assertThat(task.completedBy()).isEqualTo("alice");
    assertThat(task.data()).isEqualTo(new CallCustomerTaskData(0, true, null));
    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> stored()
            .tasksOf(number)
            .stream()
            .filter(StoredTask::open)
            .count() == 1);

  }

  @Test
  @DisplayName("AC-01 any advisor may take over the call, for example while the advisor is ill")
  void anotherAdvisorMayCompleteTheCall() {

    final var number = requestedBy("alice", "C-100001");
    final var taskId = openCallOf(number);

    as("erin").completeCallCustomer(number, taskId, new CallCustomerInput(true));

    awaitAggregate(loanRequests, number, found -> found.getCreditCheckConsent() != null);
    assertThat(stored()
        .taskOf(number, taskId)
        .orElseThrow()
        .completedBy()).isEqualTo("erin");

  }

  @Test
  @DisplayName("AC-01 only advisors read, save or complete the form")
  void onlyAdvisorsWorkOnTheForm() {

    final var number = requestedBy("alice", "C-100001");
    final var taskId = openCallOf(number);

    for (final var user : new String[] { "lea", "john", "bob", "frank" }) {
      final var notAdvisor = as(user);
      assertThatThrownBy(() -> notAdvisor.getCallCustomerForm(number, taskId))
          .as("read as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
      assertThatThrownBy(() -> notAdvisor.saveCallCustomerDraft(number, taskId, new CallCustomerInput(true)))
          .as("save as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
      assertThatThrownBy(() -> notAdvisor.completeCallCustomer(number, taskId, new CallCustomerInput(true)))
          .as("complete as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
    }
    assertThatThrownBy(() -> as(null).getCallCustomerForm(number, taskId))
        .as("read by nobody who is logged in")
        .isInstanceOf(HttpClientErrorException.Forbidden.class);

    assertThat(stored()
        .taskOf(number, taskId)
        .orElseThrow()
        .open()).isTrue();

  }

  @Test
  @DisplayName("AC-01 a task which is done, unknown, or of another loan request is not found")
  void taskWhichIsNotOpenIsNotFound() {

    final var number = requestedBy("alice", "C-100001");
    final var taskId = openCallOf(number);
    final var other = requestedBy("alice", "C-100002");
    final var advisor = as("alice");

    assertThatThrownBy(() -> advisor.getCallCustomerForm(number, "unknown"))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    assertThatThrownBy(() -> advisor.getCallCustomerForm(other, taskId))
        .isInstanceOf(HttpClientErrorException.NotFound.class);

    advisor.completeCallCustomer(number, taskId, new CallCustomerInput(true));

    assertThatThrownBy(() -> advisor.completeCallCustomer(number, taskId, new CallCustomerInput(true)))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    assertThatThrownBy(() -> advisor.saveCallCustomerDraft(number, taskId, new CallCustomerInput(false)))
        .isInstanceOf(HttpClientErrorException.NotFound.class);

  }

}
