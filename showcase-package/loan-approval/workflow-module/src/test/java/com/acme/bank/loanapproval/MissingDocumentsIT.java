package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import java.util.Map;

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
import com.acme.bank.loanapproval.api.client.model.RegisterDocumentsInput;
import com.acme.bank.loanapproval.api.client.model.RejectionReason;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.simulator.testapi.client.CorrespondenceApi;
import com.acme.bank.simulator.testapi.client.model.LetterRecord;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("Missing or rejected documents are requested, registered and rechecked")
class MissingDocumentsIT extends ScenarioTest {

  private static final DocumentHandedIn IDENTITY = new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-3001");

  private static final DocumentHandedIn INCOME = new DocumentHandedIn(DocumentType.PROOF_OF_INCOME, "ARC-3002");

  private static final DocumentHandedIn STATEMENTS = new DocumentHandedIn(DocumentType.BANK_STATEMENTS, "ARC-3003");

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private PlatformTransactionManager transactionManager;

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  private StoredLoanRequests stored;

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

  private LetterRecord letterOf(
      final String reference) {

    try {
      return letters.letter(reference);
    } catch (HttpClientErrorException.NotFound notSentYet) {
      return null;
    }

  }

  private LetterRecord awaitLetter(
      final String reference) {

    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> letterOf(reference) != null);
    return letterOf(reference);

  }

  /** Alice requests 25,000.00 EUR for Jane Roe with the three documents and confirms the call. */
  private String confirmedCall() {

    final var number = as("alice")
        .requestLoan(new LoanRequest("alice", "C-100001", new BigDecimal("25000.00"), 60, "A new kitchen",
            List.of(IDENTITY, INCOME, STATEMENTS)))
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

  private void accept(
      final String number,
      final OpenDocumentTask check) {

    as("frank").completeCheckDocument(number, check.taskId(), new CheckDocumentInput(DocumentDecision.ACCEPT, null, null));

  }

  /**
   * The identity document and the bank statements are accepted, the proof of income is rejected as
   * expired: the loan request asks the customer for it and waits.
   */
  private String waitingForDocuments() {

    final var number = confirmedCall();
    for (final var check : awaitChecks(number, 3)) {
      if (check.documentType() == DocumentType.PROOF_OF_INCOME) {
        as("frank").completeCheckDocument(number, check.taskId(),
            new CheckDocumentInput(DocumentDecision.REJECT, RejectionReason.EXPIRED, "Valid until June"));
      } else {
        accept(number, check);
      }
    }
    awaitAggregate(loanRequests, number, found -> found.getStatus() == LoanRequestStatus.WAITING_FOR_DOCUMENTS);
    return number;

  }

  private static RegisterDocumentsInput newIncome() {

    return new RegisterDocumentsInput(List.of(new DocumentHandedIn(DocumentType.PROOF_OF_INCOME, "ARC-3102")));

  }

  @SuppressWarnings("unchecked")
  private static List<Map<String, Object>> listOf(
      final Object value) {

    return (List<Map<String, Object>>) value;

  }

  @Test
  @DisplayName("AC-09 a rejected document: the letter MISSING_DOCUMENTS_REQUESTED names it with its reason and the status is Waiting for documents")
  void aRejectedDocumentIsRequestedAgain() {

    final var number = waitingForDocuments();

    final var letter = awaitLetter(number + "-MISSING_DOCUMENTS_REQUESTED-1");
    assertThat(letter.template()).isEqualTo("MISSING_DOCUMENTS_REQUESTED");
    assertThat(letter.recipientKind()).isEqualTo("CUSTOMER");
    assertThat(letter.recipientId()).isEqualTo("C-100001");
    assertThat(letter.data()).containsEntry("loanRequestNumber", number);
    assertThat(listOf(letter.data().get("rejectedDocuments")))
        .singleElement()
        .satisfies(rejected -> assertThat(rejected)
            .containsEntry("documentType", "PROOF_OF_INCOME")
            .containsEntry("archiveReference", "ARC-3002")
            .containsEntry("reason", "EXPIRED")
            .containsEntry("note", "Valid until June"));
    assertThat(letter.data().get("missingDocumentTypes")).isEqualTo(List.of("PROOF_OF_INCOME"));
    assertThat(letter.timesSent()).isEqualTo(1);
    final var shown = CockpitCases.awaitCase(cockpit, number, workflow -> workflow
        .getDetails()
        .get("status")
        .toString()
        .contains("Waiting for documents"));
    assertThat(shown.getEndedAt()).as("the case goes on").isNull();

  }

  @Test
  @DisplayName("AC-09 a required document type nobody handed in is named in the letter as well")
  void aMissingTypeIsNamed() {

    final var number = as("alice")
        .requestLoan(new LoanRequest("alice", "C-100001", new BigDecimal("25000.00"), 60, "A new kitchen",
            List.of(IDENTITY, INCOME)))
        .loanRequestNumber();
    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> stored()
            .tasksOf(number)
            .stream()
            .anyMatch(StoredTask::open));
    as("alice").completeCallCustomer(number, stored()
        .tasksOf(number)
        .getFirst()
        .taskId(), new CallCustomerInput(true));

    awaitChecks(number, 2).forEach(check -> accept(number, check));

    final var letter = awaitLetter(number + "-MISSING_DOCUMENTS_REQUESTED-1");
    assertThat(letter.data().get("missingDocumentTypes")).isEqualTo(List.of("BANK_STATEMENTS"));
    assertThat(listOf(letter.data().get("rejectedDocuments"))).isEmpty();

  }

  @Test
  @DisplayName("AC-10 frank registers a new proof of income: only the new document gets a Check document task")
  void onlyTheNewDocumentIsChecked() {

    final var number = waitingForDocuments();

    as("frank").registerMissingDocuments(number, newIncome());

    final var checks = awaitChecks(number, 1);
    assertThat(checks)
        .singleElement()
        .satisfies(check -> {
          assertThat(check.documentType()).isEqualTo(DocumentType.PROOF_OF_INCOME);
          assertThat(check.archiveReference()).isEqualTo("ARC-3102");
        });
    final var loanRequest = awaitAggregate(loanRequests, number,
        found -> found.getStatus() == LoanRequestStatus.CHECKING_DOCUMENTS);
    assertThat(loanRequest.getDocuments())
        .extracting(document -> document.archiveReference() + ":" + document.decision())
        .containsExactlyInAnyOrder("ARC-3001:ACCEPT", "ARC-3002:REJECT", "ARC-3003:ACCEPT", "ARC-3102:null");
    assertThat(stored()
        .tasksOf(number)
        .stream()
        .filter(StoredTask::open)).as("no task for what was accepted").hasSize(1);

  }

  @Test
  @DisplayName("AC-10 an advisor may register the documents too, and the new document accepted lets the loan request go on")
  void anAdvisorRegistersAndTheCheckGoesOn() {

    final var number = waitingForDocuments();

    as("alice").registerMissingDocuments(number, newIncome());
    accept(number, awaitChecks(number, 1).getFirst());

    final var loanRequest = awaitAggregate(loanRequests, number, found -> found.getCreditCheckNumber() != null);
    assertThat(loanRequest.getDocumentsComplete()).isTrue();
    assertThat(loanRequest.missingDocumentTypes()).isEmpty();
    assertThat(loanRequest.getLastActionBy()).isEqualTo("frank");

  }

  @Test
  @DisplayName("AC-10 a new document which is rejected too starts the next round with a letter of its own")
  void aSecondRejectionAsksAgain() {

    final var number = waitingForDocuments();
    as("frank").registerMissingDocuments(number, newIncome());

    as("frank").completeCheckDocument(number, awaitChecks(number, 1).getFirst().taskId(),
        new CheckDocumentInput(DocumentDecision.REJECT, RejectionReason.UNREADABLE, null));

    final var second = awaitLetter(number + "-MISSING_DOCUMENTS_REQUESTED-2");
    assertThat(listOf(second.data().get("rejectedDocuments")))
        .extracting(rejected -> rejected.get("archiveReference"))
        .containsExactlyInAnyOrder("ARC-3002", "ARC-3102");
    awaitAggregate(loanRequests, number, found -> found.getStatus() == LoanRequestStatus.WAITING_FOR_DOCUMENTS);

  }

  @Test
  @DisplayName("AC-10 only advisors and the back office register documents, only while the loan request waits for them")
  void whoMayRegisterAndWhen() {

    final var number = confirmedCall();
    awaitChecks(number, 3);

    assertThatThrownBy(() -> as("frank").registerMissingDocuments(number, newIncome()))
        .as("while the documents are checked")
        .isInstanceOf(HttpClientErrorException.Conflict.class);

    final var waiting = waitingForDocuments();
    for (final var user : new String[] { "lea", "bob", "john", "grace" }) {
      assertThatThrownBy(() -> as(user).registerMissingDocuments(waiting, newIncome()))
          .as("as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
    }
    assertThatThrownBy(() -> CockpitUsers
        .callingAs(null, PORT)
        .registerMissingDocuments(waiting, newIncome())).isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThatThrownBy(() -> as("frank").registerMissingDocuments("LR-0000-000000", newIncome()))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    assertThat(loanRequests
        .findById(waiting)
        .orElseThrow()
        .getStatus()).as("nothing happened").isEqualTo(LoanRequestStatus.WAITING_FOR_DOCUMENTS);

  }

  @Test
  @DisplayName("AC-10 rows without a type or an archive reference, no rows, and a reference the case has already are refused")
  void refusesWhatIsNoDocument() {

    final var number = waitingForDocuments();

    for (final var rows : List.of(
        List.<DocumentHandedIn>of(),
        List.of(new DocumentHandedIn(DocumentType.PROOF_OF_INCOME, " ")),
        List.of(new DocumentHandedIn(null, "ARC-3200")),
        List.of(new DocumentHandedIn(DocumentType.PROOF_OF_INCOME, "ARC-3001")),
        List.of(new DocumentHandedIn(DocumentType.PROOF_OF_INCOME, "ARC-3201"),
            new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-3201")))) {
      assertThatThrownBy(() -> as("frank").registerMissingDocuments(number, new RegisterDocumentsInput(rows)))
          .as("rows %s", rows)
          .isInstanceOf(HttpClientErrorException.BadRequest.class);
    }
    assertThat(loanRequests
        .findById(number)
        .orElseThrow()
        .getStatus()).as("still waiting").isEqualTo(LoanRequestStatus.WAITING_FOR_DOCUMENTS);

  }

  @Test
  @DisplayName("AC-10 Register missing documents is an action of the case page for advisors and the back office while the loan request waits")
  void theCasePageOffersTheAction() {

    final var number = confirmedCall();
    awaitChecks(number, 3);
    assertThat(as("frank")
        .getLoanRequestCase(number)
        .allowedActions()).as("while the documents are checked").isEmpty();

    final var waiting = waitingForDocuments();

    for (final var user : new String[] { "alice", "frank" }) {
      assertThat(as(user)
          .getLoanRequestCase(waiting)
          .allowedActions())
              .as("as %s", user)
              .extracting(action -> action.getValue())
              .contains("REGISTER_MISSING_DOCUMENTS")
              .doesNotContain("CHANGE_ADVISOR");
    }
    assertThat(as("lea")
        .getLoanRequestCase(waiting)
        .allowedActions())
            .extracting(action -> action.getValue())
            .as("a team lead changes the advisor and registers nothing")
            .containsExactly("CHANGE_ADVISOR", "WITHDRAW_LOAN_REQUEST");
    assertThat(as("alice")
        .getLoanRequestCase(waiting)
        .documents())
            .extracting(document -> document.archiveReference() + ":" + document.decision())
            .contains("ARC-3002:REJECT", "ARC-3001:ACCEPT");

  }

  @Test
  @DisplayName("AC-11 after the deadline without new documents the letter LOAN_REQUEST_CLOSED_INCOMPLETE is sent and the case ends as Incomplete")
  void theCaseClosesIncomplete() {

    final var number = waitingForDocuments();

    final var letter = awaitLetter(number + "-LOAN_REQUEST_CLOSED_INCOMPLETE");

    assertThat(letter.template()).isEqualTo("LOAN_REQUEST_CLOSED_INCOMPLETE");
    assertThat(letter.recipientId()).isEqualTo("C-100001");
    assertThat(letter.timesSent()).isEqualTo(1);
    final var shown = CockpitCases.awaitCase(cockpit, number, workflow -> workflow.getEndedAt() != null);
    assertThat(shown
        .getDetails()
        .get("status")
        .toString()).contains("Incomplete");
    assertThat(awaitAggregate(loanRequests, number, found -> found.getStatus() == LoanRequestStatus.INCOMPLETE)
        .isOpen()).isFalse();

  }

  @Test
  @DisplayName("AC-11 a case which closed refuses new documents with 409 and offers no action")
  void aClosedCaseTakesNoDocuments() {

    final var number = waitingForDocuments();
    awaitAggregate(loanRequests, number, found -> found.getStatus() == LoanRequestStatus.INCOMPLETE);

    assertThatThrownBy(() -> as("frank").registerMissingDocuments(number, newIncome()))
        .isInstanceOf(HttpClientErrorException.Conflict.class);
    assertThat(as("lea")
        .getLoanRequestCase(number)
        .allowedActions()).isEmpty();
    assertThat(as("frank")
        .getLoanRequestCase(number)
        .allowedActions()).isEmpty();

  }

  @Test
  @DisplayName("AC-10 documents which arrive before the deadline stop the deadline: the case is not closed later")
  void newDocumentsStopTheDeadline() {

    final var number = waitingForDocuments();
    as("frank").registerMissingDocuments(number, newIncome());
    final var check = awaitChecks(number, 1).getFirst();

    // The test property sets the deadline to twenty seconds, so watch beyond it with the check open.
    await()
        .during(Duration.ofSeconds(22))
        .atMost(Duration.ofSeconds(40))
        .until(() -> letterOf(number + "-LOAN_REQUEST_CLOSED_INCOMPLETE") == null);

    assertThat(loanRequests
        .findById(number)
        .orElseThrow()
        .getStatus()).isEqualTo(LoanRequestStatus.CHECKING_DOCUMENTS);
    accept(number, check);

  }

}
