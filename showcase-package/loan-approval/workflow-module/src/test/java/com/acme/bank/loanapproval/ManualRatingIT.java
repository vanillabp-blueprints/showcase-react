package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.externalsystems.creditrating.callback.client.model.CreditReport;
import com.acme.bank.loanapproval.api.client.LoanApprovalApi;
import com.acme.bank.loanapproval.api.client.model.RateManuallyInput;
import com.acme.bank.loanapproval.creditcheck.CreditCheck;
import com.acme.bank.loanapproval.creditcheck.CreditCheckRepository;
import com.acme.bank.loanapproval.creditcheck.CreditCheckStatus;
import com.acme.bank.loanapproval.creditcheck.ScoreSource;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.usertask.RateManuallyTaskData;

import io.vanillabp.cockpit.devshell.simulator.api.client.SimulatorApi;
import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("The agency does not answer and the risk team rates the customer manually")
class ManualRatingIT extends ScenarioTest {

  /** Paula Slow: the agency never answers her. */
  private static final String PAULA_SLOW = "C-100005";

  /** Jane Roe: the agency answers at once. */
  private static final String JANE_ROE = "C-100001";

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private CreditCheckRepository creditChecks;

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  @Autowired
  private PlatformTransactionManager transactionManager;

  private StoredLoanRequests stored;

  private final SimulatorApi cockpitReports = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(SimulatorApi.class);

  private final com.acme.bank.externalsystems.creditrating.callback.client.DefaultApi callback = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create("http://localhost:" + PORT + "/callbacks/credit-agency")))
      .build()
      .createClient(com.acme.bank.externalsystems.creditrating.callback.client.DefaultApi.class);

  @BeforeEach
  void prepare() {

    stored = new StoredLoanRequests(loanRequests, transactionManager);

  }

  private static LoanApprovalApi as(
      final String user) {

    return CockpitUsers.callingAs(user, PORT);

  }

  /** A loan request whose credit check waits for the manual rating: the number of the credit check and of the task. */
  private record WaitingForRating(
      String loanRequestNumber,
      String creditCheckNumber,
      String taskId) {
  }

  private WaitingForRating waitingForRating() {

    final var number = new LoanRequestsWithCompleteDocuments(stored, PORT).of(PAULA_SLOW);
    final var loanRequest = awaitAggregate(loanRequests, number, found -> found.getCreditCheckNumber() != null);
    final var creditCheckNumber = loanRequest.getCreditCheckNumber();
    await()
        .atMost(SCHEDULER_TIMEOUT)
        .pollInterval(Duration.ofMillis(200))
        .until(() -> openRatingOf(creditCheckNumber) != null);
    return new WaitingForRating(number, creditCheckNumber, openRatingOf(creditCheckNumber));

  }

  private String openRatingOf(
      final String creditCheckNumber) {

    try {
      return as("bob")
          .openRateManually(creditCheckNumber)
          .taskId();
    } catch (HttpClientErrorException.NotFound notOpen) {
      return null;
    }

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
    } catch (HttpClientErrorException.NotFound e) {
      return null;
    }

  }

  private CreditCheck creditCheckOf(
      final String creditCheckNumber) {

    return creditChecks
        .findById(creditCheckNumber)
        .orElseThrow();

  }

  private static final RateManuallyInput RATED = new RateManuallyInput(710, "second agency, report of 19 Nov");

  @Test
  @DisplayName("AC-14 customer C-100005 gets no answer, so after the waiting time the credit check has the status Manual rating and the task opens")
  void withoutAnAnswerTheTaskOpens() {

    final var waiting = waitingForRating();

    final var creditCheck = creditCheckOf(waiting.creditCheckNumber());
    assertThat(creditCheck.getStatus()).isEqualTo(CreditCheckStatus.MANUAL_RATING);
    assertThat(creditCheck.getScore()).isNull();
    assertThat(creditCheck.getAgencyReference()).isNotNull();
    final var shown = CockpitCases.awaitCase(cockpit, waiting.creditCheckNumber(), workflow -> workflow
        .getDetails()
        .get("status")
        .toString()
        .contains("Manual rating"));
    assertThat(shown.getDetails()).containsEntry("status", Map.of("en", "Manual rating", "de", "Manuelle Bewertung"));
    assertThat(shown.getEndedAt()).isNull();
    assertThat(stored.tasksOf(waiting.loanRequestNumber()))
        .as("the task belongs to the credit check, not to the loan request")
        .noneMatch(StoredLoanRequests.StoredTask::open);

  }

  @Test
  @DisplayName("AC-14 the task is for RISK_TEAM, assigned to nobody, due one day later, with a forced notification (always), titled for the customer")
  void theTaskIsForTheRiskTeam() {

    final var waiting = waitingForRating();

    final var report = awaitReport(waiting.taskId(), found -> found.get("details") != null);

    assertThat(report)
        .containsEntry("candidateGroups", List.of("RISK_TEAM"))
        .containsEntry("notificationDelivery", "FORCE")
        .containsEntry("title", Map.of(
            "en", "Rate Paula Slow manually, the agency did not answer",
            "de", "Paula Slow manuell bewerten, die Auskunftei hat nicht geantwortet"));
    assertThat(report.get("assignee")).isNull();
    assertThat(OffsetDateTime.parse((String) report.get("dueDate")))
        .isCloseTo(OffsetDateTime.now().plusDays(1), within(1, ChronoUnit.MINUTES));
    @SuppressWarnings("unchecked")
    final var details = (Map<String, Object>) report.get("details");
    assertThat(details)
        .containsEntry("customer", "Paula Slow")
        .containsEntry("askedFor", Map.of("en", "Loan request", "de", "Kreditantrag"));

  }

  @Test
  @DisplayName("AC-14 the score and the source entered by bob reach the loan request, which goes on once")
  void theScoreOfBobReachesTheLoanRequest() {

    final var waiting = waitingForRating();

    as("bob").completeRateManually(waiting.creditCheckNumber(), waiting.taskId(), RATED);

    final var loanRequest = awaitAggregate(loanRequests, waiting.loanRequestNumber(),
        found -> found.getCreditScore() != null);
    assertThat(loanRequest.getCreditScore()).isEqualTo(710);
    awaitAggregate(loanRequests, waiting.loanRequestNumber(),
        found -> found.getStatus() == LoanRequestStatus.WAITING_FOR_INTEREST_RATES);
    final var creditCheck = awaitAggregate(creditChecks, waiting.creditCheckNumber(),
        found -> found.getStatus() == CreditCheckStatus.FINISHED);
    assertThat(creditCheck.getScore()).isEqualTo(710);
    assertThat(creditCheck.getScoreSource()).isEqualTo(ScoreSource.MANUAL);
    assertThat(creditCheck.getManualSource()).isEqualTo("second agency, report of 19 Nov");
    assertThat(creditCheck.getRatedBy()).isEqualTo("bob");
    assertThat(creditCheck.getResultReportedAt()).isNotNull();
    assertThat(creditCheck.getFinishedAt()).isNotNull();
    CockpitCases.awaitCase(cockpit, waiting.creditCheckNumber(), workflow -> workflow.getEndedAt() != null);

  }

  @Test
  @DisplayName("AC-14 an agency answer which comes after the 2 days is ignored: the score stays the one entered by hand")
  void aLateAnswerOfTheAgencyIsIgnored() {

    final var waiting = waitingForRating();
    final var creditCheck = creditCheckOf(waiting.creditCheckNumber());

    final var late = new CreditReport(creditCheck.getAgencyReference(), creditCheck.getCreditCheckNumber(), 900,
        OffsetDateTime.now());
    assertThat(callback
        .creditReportReady(late)
        .getStatusCode()
        .value()).isEqualTo(204);

    assertThat(creditCheckOf(waiting.creditCheckNumber()).getScore()).as("the late answer is not taken").isNull();
    assertThat(creditCheckOf(waiting.creditCheckNumber()).getStatus()).isEqualTo(CreditCheckStatus.MANUAL_RATING);
    assertThat(loanRequests
        .findById(waiting.loanRequestNumber())
        .orElseThrow()
        .getCreditScore()).isNull();
    assertThat(openRatingOf(waiting.creditCheckNumber())).as("the task is still open").isEqualTo(waiting.taskId());

    as("bob").completeRateManually(waiting.creditCheckNumber(), waiting.taskId(), RATED);
    awaitAggregate(creditChecks, waiting.creditCheckNumber(), found -> found.getStatus() == CreditCheckStatus.FINISHED);
    assertThat(callback
        .creditReportReady(late)
        .getStatusCode()
        .value()).as("an answer after the end is taken as well, and ignored").isEqualTo(204);

    assertThat(creditCheckOf(waiting.creditCheckNumber()).getScore()).isEqualTo(710);
    assertThat(awaitAggregate(loanRequests, waiting.loanRequestNumber(), found -> found.getCreditScore() != null)
        .getCreditScore()).isEqualTo(710);

  }

  @Test
  @DisplayName("AC-14 an answer in time opens no task: the credit check never has the status Manual rating")
  void anAnswerInTimeOpensNoTask() {

    final var number = new LoanRequestsWithCompleteDocuments(stored, PORT).of(JANE_ROE);
    final var loanRequest = awaitAggregate(loanRequests, number, found -> found.getCreditScore() != null);
    final var creditCheck = awaitAggregate(creditChecks, loanRequest.getCreditCheckNumber(),
        found -> found.getStatus() == CreditCheckStatus.FINISHED);

    assertThat(creditCheck.getScoreSource()).isEqualTo(ScoreSource.AGENCY);
    assertThat(creditCheck.getRatedBy()).isNull();
    assertThatThrownBy(() -> as("bob").openRateManually(creditCheck.getCreditCheckNumber()))
        .isInstanceOf(HttpClientErrorException.NotFound.class);

  }

  @Test
  @DisplayName("11.3 the form shows customer, who asked for which case and when the agency was asked, and keeps a draft with the task only")
  void theFormShowsTheCaseAndKeepsADraft() {

    final var waiting = waitingForRating();

    final var form = as("bob").getRateManuallyForm(waiting.creditCheckNumber(), waiting.taskId());
    assertThat(form.customerName()).isEqualTo("Paula Slow");
    assertThat(form.askedBy().name()).isEqualTo("LOAN_REQUEST");
    assertThat(form.askingCaseNumber()).isEqualTo(waiting.loanRequestNumber());
    assertThat(form.agencyAskedAt()).isNotNull();
    assertThat(form.score()).isNull();
    assertThat(form.source()).isNull();

    as("bob").saveRateManuallyDraft(waiting.creditCheckNumber(), waiting.taskId(), new RateManuallyInput(640, "draft source"));

    final var reopened = as("carol").getRateManuallyForm(waiting.creditCheckNumber(), waiting.taskId());
    assertThat(reopened.score()).isEqualTo(640);
    assertThat(reopened.source()).isEqualTo("draft source");
    assertThat(creditCheckOf(waiting.creditCheckNumber()).getScore()).as("a draft is no score").isNull();
    assertThat(openRatingOf(waiting.creditCheckNumber())).as("a draft completes nothing").isEqualTo(waiting.taskId());
    assertThat(loanRequests
        .findById(waiting.loanRequestNumber())
        .orElseThrow()
        .getCreditScore()).isNull();
    assertThat(storedDraftOf(waiting)).isEqualTo(new RateManuallyTaskData(640, "draft source"));

  }

  private RateManuallyTaskData storedDraftOf(
      final WaitingForRating waiting) {

    return new TransactionTemplate(transactionManager).execute(status -> creditChecks
        .findById(waiting.creditCheckNumber())
        .orElseThrow()
        .getTask(waiting.taskId())
        .orElseThrow()
        .<RateManuallyTaskData>getData());

  }

  @Test
  @DisplayName("11.3 the score is a whole number from 0 to 1000 and the source is required: nothing else completes the task")
  void scoreAndSourceAreChecked() {

    final var waiting = waitingForRating();
    final var bob = as("bob");
    final var number = waiting.creditCheckNumber();

    assertRefused(() -> bob.completeRateManually(number, waiting.taskId(), new RateManuallyInput(null, null)),
        "score:MISSING", "source:MISSING");
    assertRefused(() -> bob.completeRateManually(number, waiting.taskId(), new RateManuallyInput(1001, "x")),
        "score:OUT_OF_RANGE");
    assertRefused(() -> bob.completeRateManually(number, waiting.taskId(), new RateManuallyInput(-1, "x")),
        "score:OUT_OF_RANGE");
    assertRefused(() -> bob.completeRateManually(number, waiting.taskId(), new RateManuallyInput(500, "   ")),
        "source:MISSING");

    assertThat(openRatingOf(number)).as("nothing was completed").isEqualTo(waiting.taskId());

    bob.completeRateManually(number, waiting.taskId(), new RateManuallyInput(0, "lowest"));
    assertThat(awaitAggregate(creditChecks, number, found -> found.getScore() != null).getScore()).isZero();

  }

  private static void assertRefused(
      final org.assertj.core.api.ThrowableAssert.ThrowingCallable call,
      final String... fieldAndCode) {

    assertThatThrownBy(call)
        .isInstanceOfSatisfying(HttpClientErrorException.BadRequest.class, refused -> {
          for (final var entry : fieldAndCode) {
            final var parts = entry.split(":");
            assertThat(refused.getResponseBodyAsString())
                .contains("\"field\":\"" + parts[0] + "\"")
                .contains("\"code\":\"" + parts[1] + "\"");
          }
        });

  }

  @Test
  @DisplayName("11.2 only RISK_TEAM reads, saves or completes the form")
  void onlyTheRiskTeamWorksOnTheForm() {

    final var waiting = waitingForRating();
    final var number = waiting.creditCheckNumber();

    for (final var user : new String[] { "alice", "lea", "frank", "dave", "grace", "john" }) {
      final var notRiskTeam = as(user);
      assertThatThrownBy(() -> notRiskTeam.openRateManually(number))
          .as("find as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
      assertThatThrownBy(() -> notRiskTeam.getRateManuallyForm(number, waiting.taskId()))
          .as("read as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
      assertThatThrownBy(() -> notRiskTeam.saveRateManuallyDraft(number, waiting.taskId(), RATED))
          .as("save as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
      assertThatThrownBy(() -> notRiskTeam.completeRateManually(number, waiting.taskId(), RATED))
          .as("complete as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
    }
    assertThatThrownBy(() -> as(null).getRateManuallyForm(number, waiting.taskId()))
        .as("read by nobody who is logged in")
        .isInstanceOf(HttpClientErrorException.Forbidden.class);

    assertThat(openRatingOf(number)).isEqualTo(waiting.taskId());

  }

  @Test
  @DisplayName("11.3 a task which is unknown or of another credit check is not found, and a done task is read only")
  void aTaskWhichIsNotOpenIsNotFound() {

    final var waiting = waitingForRating();
    final var number = waiting.creditCheckNumber();
    final var bob = as("bob");

    assertThatThrownBy(() -> bob.getRateManuallyForm(number, "unknown"))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    assertThatThrownBy(() -> bob.getRateManuallyForm("CC-1999-000001", waiting.taskId()))
        .isInstanceOf(HttpClientErrorException.NotFound.class);

    bob.completeRateManually(number, waiting.taskId(), RATED);

    assertThat(bob
        .getRateManuallyForm(number, waiting.taskId())
        .readOnly()).as("a done task can be read, not changed").isTrue();
    assertThatThrownBy(() -> bob.completeRateManually(number, waiting.taskId(), RATED))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    assertThatThrownBy(() -> bob.openRateManually(number))
        .isInstanceOf(HttpClientErrorException.NotFound.class);

  }

  @Test
  @DisplayName("7 the case page of a credit check shows number, customer, who asked, agency reference, score and its source with who rated")
  void theCasePageShowsTheCreditCheck() {

    final var waiting = waitingForRating();
    final var number = waiting.creditCheckNumber();

    final var waitingPage = as("grace").getCreditCheckCase(number);
    assertThat(waitingPage.creditCheckNumber()).isEqualTo(number);
    assertThat(waitingPage.customerName()).isEqualTo("Paula Slow");
    assertThat(waitingPage.askedBy().name()).isEqualTo("LOAN_REQUEST");
    assertThat(waitingPage.askingCaseNumber()).isEqualTo(waiting.loanRequestNumber());
    assertThat(waitingPage.agencyReference()).startsWith("AG-");
    assertThat(waitingPage.status().en()).isEqualTo("Manual rating");
    assertThat(waitingPage.status().de()).isEqualTo("Manuelle Bewertung");
    assertThat(waitingPage.score()).isNull();
    assertThat(waitingPage.scoreSource()).isNull();

    as("bob").completeRateManually(number, waiting.taskId(), RATED);
    awaitAggregate(creditChecks, number, found -> found.getStatus() == CreditCheckStatus.FINISHED);

    final var done = as("bob").getCreditCheckCase(number);
    assertThat(done.status().en()).isEqualTo("Finished");
    assertThat(done.score()).isEqualTo(710);
    assertThat(done.scoreSource().name()).isEqualTo("MANUAL");
    assertThat(done.ratedBy()).isEqualTo("bob");

    assertThatThrownBy(() -> as("alice").getCreditCheckCase(number)).isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThatThrownBy(() -> as("bob").getCreditCheckCase("CC-1999-000001")).isInstanceOf(HttpClientErrorException.NotFound.class);

  }

  @Test
  @DisplayName("7 the credit check of an agency answer names the agency as the source of the score")
  void theAgencyIsTheSourceOfItsScore() {

    final var number = new LoanRequestsWithCompleteDocuments(stored, PORT).of(JANE_ROE);
    final var loanRequest = awaitAggregate(loanRequests, number, found -> found.getCreditScore() != null);
    awaitAggregate(creditChecks, loanRequest.getCreditCheckNumber(), found -> found.getStatus() == CreditCheckStatus.FINISHED);

    final var page = as("bob").getCreditCheckCase(loanRequest.getCreditCheckNumber());

    assertThat(page.scoreSource().name()).isEqualTo("AGENCY");
    assertThat(page.ratedBy()).isNull();
    assertThat(page.score()).isEqualTo(820);

  }

}
