package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.assertj.core.api.Assertions.within;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;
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
import com.acme.bank.loanapproval.api.client.model.CheckDocumentInput;
import com.acme.bank.loanapproval.api.client.model.DocumentDecision;
import com.acme.bank.loanapproval.api.client.model.DocumentHandedIn;
import com.acme.bank.loanapproval.api.client.model.DocumentType;
import com.acme.bank.loanapproval.api.client.model.LoanRequest;
import com.acme.bank.loanapproval.api.client.model.OpenDocumentTask;
import com.acme.bank.loanapproval.api.client.model.RejectionReason;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.CheckDecision;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.usertask.CheckDocumentTaskData;

import io.vanillabp.cockpit.devshell.simulator.api.client.SimulatorApi;
import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("The back office checks the documents of a loan request")
class CheckDocumentsIT extends ScenarioTest {

  private static final DocumentHandedIn IDENTITY = new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-1001");

  private static final DocumentHandedIn INCOME = new DocumentHandedIn(DocumentType.PROOF_OF_INCOME, "ARC-1002");

  private static final DocumentHandedIn STATEMENTS = new DocumentHandedIn(DocumentType.BANK_STATEMENTS, "ARC-1003");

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

  /** Alice requests 25,000.00 EUR for Jane Roe with the documents, and confirms the call. */
  private String confirmedCallWith(
      final BigDecimal amount,
      final DocumentHandedIn... documents) {

    final var number = as("alice")
        .requestLoan(new LoanRequest("alice", "C-100001", amount, 60, "A new kitchen", List.of(documents)))
        .loanRequestNumber();
    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> stored()
            .tasksOf(number)
            .stream()
            .anyMatch(StoredTask::open));
    final var call = stored()
        .tasksOf(number)
        .stream()
        .filter(StoredTask::open)
        .findFirst()
        .orElseThrow()
        .taskId();
    as("alice").completeCallCustomer(number, call, new CallCustomerInput(true));
    return number;

  }

  private List<OpenDocumentTask> awaitChecks(
      final String number,
      final int count) {

    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> as("frank")
            .openCheckDocuments(number)
            .size() == count);
    return as("frank").openCheckDocuments(number);

  }

  private OpenDocumentTask checkOf(
      final List<OpenDocumentTask> checks,
      final DocumentType type) {

    return checks
        .stream()
        .filter(check -> check.documentType() == type)
        .findFirst()
        .orElseThrow();

  }

  private void accept(
      final String number,
      final OpenDocumentTask check) {

    as("frank").completeCheckDocument(number, check.taskId(), new CheckDocumentInput(DocumentDecision.ACCEPT, null, null));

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
  @DisplayName("AC-08 confirming the call opens one Check document task per document, all at the same time")
  void everyDocumentGetsATaskAtOnce() {

    final var number = confirmedCallWith(new BigDecimal("25000.00"), IDENTITY, INCOME, STATEMENTS);

    final var checks = awaitChecks(number, 3);

    assertThat(checks)
        .extracting(OpenDocumentTask::documentType, OpenDocumentTask::archiveReference)
        .containsExactlyInAnyOrder(
            tuple(DocumentType.IDENTITY_DOCUMENT, "ARC-1001"),
            tuple(DocumentType.PROOF_OF_INCOME, "ARC-1002"),
            tuple(DocumentType.BANK_STATEMENTS, "ARC-1003"));
    assertThat(stored()
        .tasksOf(number)
        .stream()
        .filter(StoredTask::open)
        .count()).isEqualTo(3);

  }

  @Test
  @DisplayName("AC-08 the status is Checking documents while the documents are checked")
  void statusIsCheckingDocuments() {

    final var number = confirmedCallWith(new BigDecimal("25000.00"), IDENTITY, INCOME, STATEMENTS);
    awaitChecks(number, 3);

    assertThat(loanRequests
        .findById(number)
        .orElseThrow()
        .getStatus()).isEqualTo(LoanRequestStatus.CHECKING_DOCUMENTS);
    CockpitCases.awaitCase(cockpit, number, workflow -> workflow
        .getDetails()
        .toString()
        .contains("Checking documents"));

  }

  @Test
  @DisplayName("AC-08 a Check document task is for the back office, assigned to nobody, due two days later, titled for the document")
  void taskIsForTheBackOffice() {

    final var number = confirmedCallWith(new BigDecimal("25000.00"), IDENTITY, INCOME, STATEMENTS);
    final var income = checkOf(awaitChecks(number, 3), DocumentType.PROOF_OF_INCOME);

    final var report = awaitReport(income.taskId(), found -> found.get("details") != null);

    assertThat(report)
        .containsEntry("candidateGroups", List.of("BACK_OFFICE"))
        .containsEntry("notificationDelivery", "USER_CONFIG")
        .containsEntry("title", Map.of(
            "en", "Check the proof of income of Jane Roe",
            "de", "Einkommensnachweis von Jane Roe prüfen"));
    assertThat(report.get("assignee")).isNull();
    assertThat(OffsetDateTime.parse((String) report.get("dueDate")))
        .isCloseTo(OffsetDateTime.now().plusDays(2), within(1, ChronoUnit.MINUTES));
    @SuppressWarnings("unchecked")
    final var details = (Map<String, Object>) report.get("details");
    assertThat(details)
        .containsEntry("customer", "Jane Roe")
        .containsEntry("amount", Map.of("en", "25,000.00 EUR", "de", "25.000,00 EUR"));

  }

  @Test
  @DisplayName("AC-08 the form shows customer, document type, archive reference and amount, and keeps a draft with the task only")
  void formShowsTheDocumentAndKeepsADraft() {

    final var number = confirmedCallWith(new BigDecimal("25000.00"), IDENTITY, INCOME, STATEMENTS);
    final var income = checkOf(awaitChecks(number, 3), DocumentType.PROOF_OF_INCOME);

    final var form = as("frank").getCheckDocumentForm(number, income.taskId());
    assertThat(form.customerName()).isEqualTo("Jane Roe");
    assertThat(form.documentType()).isEqualTo(DocumentType.PROOF_OF_INCOME);
    assertThat(form.archiveReference()).isEqualTo("ARC-1002");
    assertThat(form.amount()).isEqualByComparingTo("25000.00");
    assertThat(form.decision()).isNull();

    as("frank").saveCheckDocumentDraft(number, income.taskId(),
        new CheckDocumentInput(DocumentDecision.REJECT, RejectionReason.OTHER, "Coffee stain"));

    final var reopened = as("frank").getCheckDocumentForm(number, income.taskId());
    assertThat(reopened.decision()).isEqualTo(DocumentDecision.REJECT);
    assertThat(reopened.reason()).isEqualTo(RejectionReason.OTHER);
    assertThat(reopened.note()).isEqualTo("Coffee stain");
    assertThat(stored()
        .taskOf(number, income.taskId())
        .orElseThrow()
        .data()).isEqualTo(
            new CheckDocumentTaskData("ARC-1002", com.acme.bank.loanapproval.model.DocumentType.PROOF_OF_INCOME,
                CheckDecision.REJECT, com.acme.bank.loanapproval.model.RejectionReason.OTHER, "Coffee stain"));
    assertThat(awaitChecks(number, 3)).hasSize(3);
    assertThat(loanRequests
        .findById(number)
        .orElseThrow()
        .getDocuments())
            .allMatch(document -> document.decision() == null);

  }

  @Test
  @DisplayName("AC-08 the decision is required, a rejection needs a reason, the reason Other needs a note of at most 500 characters")
  void theRulesOfTheForm() {

    final var number = confirmedCallWith(new BigDecimal("25000.00"), IDENTITY, INCOME, STATEMENTS);
    final var check = awaitChecks(number, 3).getFirst();
    final var frank = as("frank");

    assertRefused(() -> frank.completeCheckDocument(number, check.taskId(), new CheckDocumentInput(null, null, null)),
        "decision", "MISSING");
    assertRefused(() -> frank.completeCheckDocument(number, check.taskId(),
        new CheckDocumentInput(DocumentDecision.REJECT, null, null)), "reason", "MISSING");
    assertRefused(() -> frank.completeCheckDocument(number, check.taskId(),
        new CheckDocumentInput(DocumentDecision.REJECT, RejectionReason.OTHER, " ")), "note", "MISSING");
    assertRefused(() -> frank.completeCheckDocument(number, check.taskId(),
        new CheckDocumentInput(DocumentDecision.REJECT, RejectionReason.OTHER, "x".repeat(501))), "note", "TOO_LONG");

    assertThat(awaitChecks(number, 3)).as("nothing was completed").hasSize(3);

  }

  private static void assertRefused(
      final org.assertj.core.api.ThrowableAssert.ThrowingCallable call,
      final String field,
      final String code) {

    assertThatThrownBy(call)
        .isInstanceOfSatisfying(HttpClientErrorException.BadRequest.class, refused -> assertThat(
            refused.getResponseBodyAsString())
                .contains("\"field\":\"" + field + "\"")
                .contains("\"code\":\"" + code + "\""));

  }

  @Test
  @DisplayName("AC-08 only the back office reads, saves or completes the form")
  void onlyTheBackOfficeWorksOnTheForm() {

    final var number = confirmedCallWith(new BigDecimal("25000.00"), IDENTITY, INCOME, STATEMENTS);
    final var check = awaitChecks(number, 3).getFirst();
    final var input = new CheckDocumentInput(DocumentDecision.ACCEPT, null, null);

    for (final var user : new String[] { "alice", "lea", "john", "bob", "carol" }) {
      final var notBackOffice = as(user);
      assertThatThrownBy(() -> notBackOffice.getCheckDocumentForm(number, check.taskId()))
          .as("read as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
      assertThatThrownBy(() -> notBackOffice.saveCheckDocumentDraft(number, check.taskId(), input))
          .as("save as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
      assertThatThrownBy(() -> notBackOffice.completeCheckDocument(number, check.taskId(), input))
          .as("complete as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
    }
    assertThatThrownBy(() -> as("john").openCheckDocuments(number))
        .as("list as somebody who sees no loan request")
        .isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThat(as("alice").openCheckDocuments(number)).as("an advisor sees which documents wait").hasSize(3);
    assertThatThrownBy(() -> as(null).getCheckDocumentForm(number, check.taskId()))
        .as("read by nobody who is logged in")
        .isInstanceOf(HttpClientErrorException.Forbidden.class);

    assertThat(awaitChecks(number, 3)).hasSize(3);

  }

  @Test
  @DisplayName("AC-08 a task which is unknown or of another loan request is not found, and a done task is read only")
  void taskWhichIsNotOpenIsNotFound() {

    final var number = confirmedCallWith(new BigDecimal("25000.00"), IDENTITY, INCOME, STATEMENTS);
    final var other = confirmedCallWith(new BigDecimal("25000.00"), IDENTITY, INCOME, STATEMENTS);
    final var checks = awaitChecks(number, 3);
    final var frank = as("frank");

    assertThatThrownBy(() -> frank.getCheckDocumentForm(number, "unknown"))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    assertThatThrownBy(() -> frank.getCheckDocumentForm(other, checks.getFirst().taskId()))
        .isInstanceOf(HttpClientErrorException.NotFound.class);

    accept(number, checks.getFirst());

    assertThat(frank
        .getCheckDocumentForm(number, checks.getFirst().taskId())
        .readOnly()).as("a done task can be read, not changed").isTrue();
    assertThatThrownBy(() -> accept(number, checks.getFirst()))
        .isInstanceOf(HttpClientErrorException.NotFound.class);

  }

  @Test
  @DisplayName("AC-08 when every document is accepted the check ends and the loan request has all required documents")
  void allDocumentsAcceptedEndsTheCheck() {

    final var number = confirmedCallWith(new BigDecimal("25000.00"), IDENTITY, INCOME, STATEMENTS);
    final var checks = awaitChecks(number, 3);

    checks.forEach(check -> accept(number, check));

    final var loanRequest = awaitAggregate(loanRequests, number, found -> found.getDocumentsComplete() != null);
    assertThat(loanRequest.getDocumentsComplete()).isTrue();
    assertThat(loanRequest.getDocuments())
        .extracting(document -> document.decision().name())
        .containsOnly("ACCEPT");
    assertThat(stored()
        .tasksOf(number)
        .stream()
        .filter(task -> task.data() instanceof CheckDocumentTaskData)
        .map(StoredTask::completedBy))
            .containsExactly("frank", "frank", "frank");
    // A LOW loan goes on after the check: it asks the credit check, decides and waits for the rates.
    CockpitCases.awaitCase(cockpit, number, workflow -> workflow
        .getDetails()
        .get("status")
        .toString()
        .contains("Waiting for interest rates"));

  }

  @Test
  @DisplayName("AC-08 three clerks complete their tasks at the same moment and every result counts")
  void clerksCompleteAtTheSameMoment() throws Exception {

    final var number = confirmedCallWith(new BigDecimal("25000.00"), IDENTITY, INCOME, STATEMENTS);
    final var checks = awaitChecks(number, 3);

    try (var clerks = Executors.newFixedThreadPool(3)) {
      final var done = new ArrayList<java.util.concurrent.Future<?>>();
      for (final var check : checks) {
        done.add(clerks.submit(() -> accept(number, check)));
      }
      for (final var one : done) {
        one.get();
      }
    }

    final var loanRequest = awaitAggregate(loanRequests, number, found -> found.getDocumentsComplete() != null);
    assertThat(loanRequest.getDocumentsComplete()).isTrue();
    assertThat(loanRequest.getDocuments())
        .extracting(document -> document.decision().name())
        .containsOnly("ACCEPT");

  }

  @Test
  @DisplayName("AC-12 without bank statements the documents are still missing when every handed-in document is accepted")
  void documentsStayMissingWithoutBankStatements() {

    final var number = confirmedCallWith(new BigDecimal("25000.00"), IDENTITY, INCOME);
    final var checks = awaitChecks(number, 2);

    checks.forEach(check -> accept(number, check));

    final var loanRequest = awaitAggregate(loanRequests, number, found -> found.getDocumentsComplete() != null);
    assertThat(loanRequest.getDocumentsComplete()).isFalse();
    assertThat(loanRequest.getDocuments())
        .extracting(document -> document.decision().name())
        .containsOnly("ACCEPT");
    assertThat(loanRequest.missingDocumentTypes())
        .containsExactly(com.acme.bank.loanapproval.model.DocumentType.BANK_STATEMENTS);
    // The process asks for the missing documents now and waits, instead of ending.
    awaitAggregate(loanRequests, number, found -> found.getStatus() == LoanRequestStatus.WAITING_FOR_DOCUMENTS);

  }

  @Test
  @DisplayName("AC-12 a rejected document leaves the documents missing as well")
  void aRejectedDocumentLeavesTheDocumentsMissing() {

    final var number = confirmedCallWith(new BigDecimal("25000.00"), IDENTITY, INCOME, STATEMENTS);
    final var checks = awaitChecks(number, 3);

    accept(number, checkOf(checks, DocumentType.IDENTITY_DOCUMENT));
    accept(number, checkOf(checks, DocumentType.BANK_STATEMENTS));
    as("frank").completeCheckDocument(number, checkOf(checks, DocumentType.PROOF_OF_INCOME).taskId(),
        new CheckDocumentInput(DocumentDecision.REJECT, RejectionReason.EXPIRED, null));

    final var loanRequest = awaitAggregate(loanRequests, number, found -> found.getDocumentsComplete() != null);
    assertThat(loanRequest.getDocumentsComplete()).isFalse();
    assertThat(loanRequest.missingDocumentTypes())
        .containsExactly(com.acme.bank.loanapproval.model.DocumentType.PROOF_OF_INCOME);
    assertThat(loanRequest
        .getDocuments()
        .stream()
        .filter(document -> "ARC-1002".equals(document.archiveReference()))
        .findFirst()
        .orElseThrow()
        .reason()).isEqualTo(com.acme.bank.loanapproval.model.RejectionReason.EXPIRED);

  }

}
