package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneId;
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
import com.acme.bank.simulator.testapi.client.CorrespondenceApi;
import com.acme.bank.simulator.testapi.client.model.LetterRecord;

import io.vanillabp.cockpit.devshell.simulator.api.client.SimulatorApi;

@DisplayName("The advisor cannot reach the customer")
class NotReachedIT extends ScenarioTest {

  private static final ZoneId VIENNA = ZoneId.of("Europe/Vienna");

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private PlatformTransactionManager transactionManager;

  private StoredLoanRequests stored;

  private final SimulatorApi cockpitReports = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(SimulatorApi.class);

  private final CorrespondenceApi letters = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(CorrespondenceApi.class);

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

  private LetterRecord letterOf(
      final String reference) {

    try {
      return letters.letter(reference);
    } catch (HttpClientErrorException.NotFound notSentYet) {
      return null;
    }

  }

  /** The next working day at 09:00 in Vienna, counted here on its own, a day at a time. */
  private static OffsetDateTime nextWorkingDayAtNine() {

    var day = OffsetDateTime
        .now(VIENNA)
        .toLocalDate()
        .plusDays(1);
    while ((day.getDayOfWeek() == DayOfWeek.SATURDAY) || (day.getDayOfWeek() == DayOfWeek.SUNDAY)) {
      day = day.plusDays(1);
    }
    return day
        .atTime(9, 0)
        .atZone(VIENNA)
        .toOffsetDateTime();

  }

  @Test
  @DisplayName("AC-04 Not reached keeps the task open with the next working day at 09:00 as follow-up date and the title of attempt 2")
  void notReachedKeepsTheTaskOpenAndSetsFollowUpAndTitle() {

    final var number = requestedByAlice();
    final var taskId = openCallOf(number);

    final var answer = as("alice").customerNotReached(number, taskId);

    final var report = awaitReport(taskId, found -> found.get("followUpDate") != null);
    assertThat(OffsetDateTime
        .parse((String) report.get("followUpDate"))
        .toInstant()).isEqualTo(nextWorkingDayAtNine().toInstant());
    assertThat(report).containsEntry("title", Map.of(
        "en", "Call Jane Roe again, attempt 2",
        "de", "Jane Roe erneut anrufen, Versuch 2"));
    assertThat(answer.attempts()).isEqualTo(1);
    assertThat(answer
        .followUpDate()
        .toInstant()).isEqualTo(nextWorkingDayAtNine().toInstant());
    final var task = stored()
        .taskOf(number, taskId)
        .orElseThrow();
    assertThat(task.open()).isTrue();
    final CallCustomerTaskData data = (CallCustomerTaskData) task.data();
    assertThat(data.attempts()).isEqualTo(1);
    assertThat(data.creditCheckConsent()).isFalse();
    assertThat(data.callAgainAt().toInstant()).isEqualTo(nextWorkingDayAtNine().toInstant());
    assertThat(as("alice")
        .getCallCustomerForm(number, taskId)
        .attempts()).isEqualTo(1);

  }

  @Test
  @DisplayName("AC-04 every attempt that did not reach the customer is counted and the title names the next one")
  void everyAttemptIsCounted() {

    final var number = requestedByAlice();
    final var taskId = openCallOf(number);

    as("alice").customerNotReached(number, taskId);
    as("erin").customerNotReached(number, taskId);

    final var report = awaitReport(taskId, found -> found
        .get("title")
        .toString()
        .contains("attempt 3"));
    assertThat(report).containsEntry("title", Map.of(
        "en", "Call Jane Roe again, attempt 3",
        "de", "Jane Roe erneut anrufen, Versuch 3"));
    assertThat(as("alice")
        .getCallCustomerForm(number, taskId)
        .attempts()).isEqualTo(2);

  }

  @Test
  @DisplayName("AC-04 only advisors press Not reached, and a task which is done is not found")
  void onlyAdvisorsPressNotReached() {

    final var number = requestedByAlice();
    final var taskId = openCallOf(number);

    for (final var user : new String[] { "lea", "john", "bob", "frank" }) {
      assertThatThrownBy(() -> as(user).customerNotReached(number, taskId))
          .as("as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
    }
    assertThatThrownBy(() -> as("alice").customerNotReached(number, "unknown"))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    assertThat(as("alice")
        .getCallCustomerForm(number, taskId)
        .attempts()).isZero();

    as("alice").completeCallCustomer(number, taskId, new CallCustomerInput(true));
    assertThatThrownBy(() -> as("alice").customerNotReached(number, taskId))
        .isInstanceOf(HttpClientErrorException.NotFound.class);

  }

  @Test
  @DisplayName("AC-05 the letter PLEASE_CALL_US is not sent before the third attempt")
  void noLetterBeforeTheThirdAttempt() {

    final var number = requestedByAlice();
    final var taskId = openCallOf(number);

    as("alice").customerNotReached(number, taskId);
    as("alice").customerNotReached(number, taskId);

    assertThat(letterOf(number + "-PLEASE_CALL_US")).isNull();

  }

  @Test
  @DisplayName("AC-05 after the third attempt the letter PLEASE_CALL_US is sent once and the task is still open")
  void theThirdAttemptSendsTheLetterOnce() {

    final var number = requestedByAlice();
    final var taskId = openCallOf(number);

    for (int attempt = 1; attempt <= 4; attempt++) {
      as("alice").customerNotReached(number, taskId);
    }

    final var letter = letterOf(number + "-PLEASE_CALL_US");
    assertThat(letter).isNotNull();
    assertThat(letter.template()).isEqualTo("PLEASE_CALL_US");
    assertThat(letter.recipientKind()).isEqualTo("CUSTOMER");
    assertThat(letter.recipientId()).isEqualTo("C-100001");
    assertThat(letter.language()).isIn("en", "de");
    assertThat(letter.data()).containsEntry("loanRequestNumber", number);
    assertThat(letter.requestsReceived()).as("the bank asked once, also after the fourth attempt").isEqualTo(1);
    assertThat(letter.timesSent()).isEqualTo(1);
    assertThat(stored()
        .taskOf(number, taskId)
        .orElseThrow()
        .open()).isTrue();
    assertThat(as("alice")
        .getCallCustomerForm(number, taskId)
        .attempts()).isEqualTo(4);

  }

  @Test
  @DisplayName("AC-05 after the attempts the advisor may still confirm and the process goes on")
  void afterTheLetterTheAdvisorMayStillConfirm() {

    final var number = requestedByAlice();
    final var taskId = openCallOf(number);
    for (int attempt = 1; attempt <= 3; attempt++) {
      as("alice").customerNotReached(number, taskId);
    }

    as("alice").completeCallCustomer(number, taskId, new CallCustomerInput(true));

    awaitAggregate(loanRequests, number, found -> found.getCreditCheckConsent() != null);
    final var task = stored()
        .taskOf(number, taskId)
        .orElseThrow();
    assertThat(task.open()).isFalse();
    assertThat(task.completedBy()).isEqualTo("alice");

  }

}
