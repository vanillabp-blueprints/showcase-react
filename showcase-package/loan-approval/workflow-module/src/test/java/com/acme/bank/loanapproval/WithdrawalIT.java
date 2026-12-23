package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import java.util.Map;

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

import com.acme.bank.loanapproval.StoredLoanRequests.StoredTask;
import com.acme.bank.loanapproval.api.client.model.CallCustomerInput;
import com.acme.bank.loanapproval.api.client.model.CaseAction;
import com.acme.bank.loanapproval.api.client.model.CheckContractInput;
import com.acme.bank.loanapproval.api.client.model.DocumentHandedIn;
import com.acme.bank.loanapproval.api.client.model.DocumentType;
import com.acme.bank.loanapproval.api.client.model.LoanRequest;
import com.acme.bank.loanapproval.api.client.model.WithdrawInput;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.simulator.testapi.client.CorrespondenceApi;
import com.acme.bank.simulator.testapi.client.ESignatureApi;
import com.acme.bank.simulator.testapi.client.model.LetterRecord;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("The advisor withdraws a loan request at any time before payout")
class WithdrawalIT extends ScenarioTest {

  /** Jane Roe signs at once. */
  private static final String JANE_ROE = "C-100001";

  /** Jim Avoidance never answers: his envelope stays open until the offer time is over. */
  private static final String JIM_AVOIDANCE = "C-100004";

  private static final String REASON = "The customer found a cheaper loan";

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  @Autowired
  private PlatformTransactionManager transactionManager;

  private StoredLoanRequests stored;

  private final CorrespondenceApi letters = simulatorClient(CorrespondenceApi.class);

  private final ESignatureApi eSignature = simulatorClient(ESignatureApi.class);

  private static <T> T simulatorClient(
      final Class<T> api) {

    return HttpServiceProxyFactory
        .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
        .build()
        .createClient(api);

  }

  @BeforeEach
  void prepare() {

    stored = new StoredLoanRequests(loanRequests, transactionManager);

  }

  private static com.acme.bank.loanapproval.api.client.LoanApprovalApi as(
      final String user) {

    return CockpitUsers.callingAs(user, PORT);

  }

  /** A loan request of alice with the call to the customer open. */
  private String requestedByAlice(
      final DocumentHandedIn... documents) {

    final var number = as("alice")
        .requestLoan(new LoanRequest("alice", JANE_ROE, new BigDecimal("25000.00"), 60, "A new kitchen",
            List.of(documents)))
        .loanRequestNumber();
    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> stored
            .tasksOf(number)
            .stream()
            .anyMatch(StoredTask::open));
    return number;

  }

  private String openCallOf(
      final String number) {

    return stored
        .tasksOf(number)
        .stream()
        .filter(StoredTask::open)
        .findFirst()
        .orElseThrow()
        .taskId();

  }

  private LetterRecord letterOf(
      final String reference) {

    try {
      return letters.letter(reference);
    } catch (HttpClientErrorException.NotFound notSent) {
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

  @Test
  @DisplayName("AC-37 alice withdraws while the call to the customer is open: the task is closed, the letter is sent and the case ends as Withdrawn")
  void aWithdrawalClosesTheOpenCallAndEndsTheCase() {

    final var number = requestedByAlice(new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-3001"));
    final var call = openCallOf(number);

    as("alice").withdrawLoanRequest(number, new WithdrawInput(REASON));

    final var withdrawn = awaitAggregate(loanRequests, number, found -> found.getStatus() == LoanRequestStatus.WITHDRAWN);
    assertThat(withdrawn.isOpen()).isFalse();
    assertThat(withdrawn.getWithdrawalReason()).isEqualTo(REASON);
    assertThat(withdrawn.getWithdrawnBy()).isEqualTo("alice");
    assertThat(withdrawn.getWithdrawnAt()).isNotNull();
    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> stored
            .taskOf(number, call)
            .orElseThrow()
            .canceled());
    assertThat(stored
        .taskOf(number, call)
        .orElseThrow()
        .open()).isFalse();
    final var letter = awaitLetter(number + "-WITHDRAWAL_CONFIRMED-1");
    assertThat(letter.template()).isEqualTo("WITHDRAWAL_CONFIRMED");
    assertThat(letter.recipientKind()).isEqualTo("CUSTOMER");
    assertThat(letter.recipientId()).isEqualTo(JANE_ROE);
    assertThat(letter.timesSent()).isEqualTo(1);
    assertThat(letter.data()).containsEntry("loanRequestNumber", number);
    final var shown = CockpitCases.awaitCase(cockpit, number, workflow -> workflow.getEndedAt() != null);
    assertThat(shown.getDetails()).containsEntry("status", Map.of("en", "Withdrawn", "de", "Zurückgezogen"));
    assertThat(letterOf(number + "-WITHDRAWAL_CONFIRMED-2")).as("no partner bank was chosen").isNull();

  }

  @Test
  @DisplayName("AC-37 lea withdraws while the back office checks documents: every open check is closed")
  void aWithdrawalClosesEveryCheckOfDocuments() {

    final var number = requestedByAlice(
        new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-3011"),
        new DocumentHandedIn(DocumentType.PROOF_OF_INCOME, "ARC-3012"));
    as("alice").completeCallCustomer(number, openCallOf(number), new CallCustomerInput(true));
    final var frank = as("frank");
    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> frank
            .openCheckDocuments(number)
            .size() == 2);
    final var checks = frank
        .openCheckDocuments(number)
        .stream()
        .map(check -> check.taskId())
        .toList();

    as("lea").withdrawLoanRequest(number, new WithdrawInput(REASON));

    final var withdrawn = awaitAggregate(loanRequests, number, found -> found.getStatus() == LoanRequestStatus.WITHDRAWN);
    assertThat(withdrawn.getWithdrawnBy()).isEqualTo("lea");
    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> checks
            .stream()
            .allMatch(check -> stored
                .taskOf(number, check)
                .orElseThrow()
                .canceled()));
    assertThat(stored
        .tasksOf(number)
        .stream()
        .noneMatch(StoredTask::open)).isTrue();
    assertThat(awaitLetter(number + "-WITHDRAWAL_CONFIRMED-1").recipientId()).isEqualTo(JANE_ROE);

  }

  @Test
  @DisplayName("AC-37 a withdrawal while the customer is to sign voids the open envelope, and the letter goes to the customer and to the chosen partner bank")
  void aWithdrawalVoidsTheEnvelopeAndWritesToThePartnerBank() {

    final var number = new LoanRequestsWithPublishedRates(stored, loanRequests, PORT).of(JIM_AVOIDANCE);
    final var waiting = awaitAggregate(loanRequests, number, found -> found.getContractEnvelopeId() != null);
    assertThat(waiting.getStatus()).isEqualTo(LoanRequestStatus.WAITING_FOR_SIGNATURE);
    new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
      final var loanRequest = loanRequests
          .findById(number)
          .orElseThrow();
      loanRequest.setPartnerBankId("PB-SOUTH");
      loanRequests.save(loanRequest);
    });

    as("alice").withdrawLoanRequest(number, new WithdrawInput(REASON));

    awaitAggregate(loanRequests, number, found -> found.getStatus() == LoanRequestStatus.WITHDRAWN);
    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> "VOIDED".equals(eSignature
            .envelope(number + "-CONTRACT-1")
            .status()));
    final var toTheCustomer = awaitLetter(number + "-WITHDRAWAL_CONFIRMED-1");
    assertThat(toTheCustomer.recipientKind()).isEqualTo("CUSTOMER");
    final var toThePartnerBank = awaitLetter(number + "-WITHDRAWAL_CONFIRMED-2");
    assertThat(toThePartnerBank.template()).isEqualTo("WITHDRAWAL_CONFIRMED");
    assertThat(toThePartnerBank.recipientKind()).isEqualTo("PARTNER_BANK");
    assertThat(toThePartnerBank.recipientId()).isEqualTo("PB-SOUTH");
    assertThat(CockpitCases
        .awaitCase(cockpit, number, workflow -> workflow.getEndedAt() != null)
        .getDetails()).containsEntry("status", Map.of("en", "Withdrawn", "de", "Zurückgezogen"));

  }

  @Test
  @DisplayName("AC-37 the reason is required: without it nothing is withdrawn")
  void aWithdrawalNeedsAReason() {

    final var number = requestedByAlice(new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-3021"));

    for (final var reason : new String[] { null, "", "   " }) {
      assertThatThrownBy(() -> as("alice").withdrawLoanRequest(number, new WithdrawInput(reason)))
          .as("reason '%s'", reason)
          .isInstanceOf(HttpClientErrorException.BadRequest.class);
    }

    assertThat(loanRequests
        .findById(number)
        .orElseThrow()
        .getStatus()).isEqualTo(LoanRequestStatus.REQUESTED);
    assertThat(stored
        .tasksOf(number)
        .stream()
        .anyMatch(StoredTask::open)).isTrue();

  }

  @Test
  @DisplayName("AC-37 only advisors and team leads withdraw, and they see the action while the case is open")
  void onlyAdvisorsAndTeamLeadsWithdraw() {

    final var number = requestedByAlice(new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-3031"));

    for (final var user : new String[] { "frank", "bob", "carol", "grace", "john" }) {
      assertThatThrownBy(() -> as(user).withdrawLoanRequest(number, new WithdrawInput(REASON)))
          .as("as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
    }
    assertThatThrownBy(() -> CockpitUsers
        .callingAs(null, PORT)
        .withdrawLoanRequest(number, new WithdrawInput(REASON))).isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThat(loanRequests
        .findById(number)
        .orElseThrow()
        .getStatus()).isEqualTo(LoanRequestStatus.REQUESTED);

    for (final var user : new String[] { "alice", "lea" }) {
      assertThat(as(user)
          .getLoanRequestCase(number)
          .allowedActions()).as("as %s", user).contains(CaseAction.WITHDRAW_LOAN_REQUEST);
    }
    for (final var user : new String[] { "frank", "bob" }) {
      assertThat(as(user)
          .getLoanRequestCase(number)
          .allowedActions()).as("as %s", user).doesNotContain(CaseAction.WITHDRAW_LOAN_REQUEST);
    }

  }

  @Test
  @DisplayName("AC-37 a second withdrawal of the same loan request is refused and changes nothing")
  void aSecondWithdrawalIsRefused() {

    final var number = requestedByAlice(new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-3041"));
    as("alice").withdrawLoanRequest(number, new WithdrawInput(REASON));
    awaitAggregate(loanRequests, number, found -> found.getStatus() == LoanRequestStatus.WITHDRAWN);

    assertThatThrownBy(() -> as("lea").withdrawLoanRequest(number, new WithdrawInput("Another reason")))
        .isInstanceOf(HttpClientErrorException.Conflict.class);

    final var after = loanRequests
        .findById(number)
        .orElseThrow();
    assertThat(after.getWithdrawalReason()).isEqualTo(REASON);
    assertThat(after.getWithdrawnBy()).isEqualTo("alice");
    assertThat(as("alice")
        .getLoanRequestCase(number)
        .allowedActions()).doesNotContain(CaseAction.WITHDRAW_LOAN_REQUEST);
    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> letterOf(number + "-WITHDRAWAL_CONFIRMED-1") != null);
    assertThat(letterOf(number + "-WITHDRAWAL_CONFIRMED-1").timesSent()).isEqualTo(1);

  }

  @Test
  @DisplayName("AC-38 a paid-out loan request does not offer the action, and a direct attempt is refused")
  void aPaidOutLoanCannotBeWithdrawn() {

    final var number = new LoanRequestsWithPublishedRates(stored, loanRequests, PORT).of(JANE_ROE, new BigDecimal("4000.00"));
    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> openCheckOf(number) != null);
    as("frank").completeCheckContract(number, openCheckOf(number), new CheckContractInput(true, true));
    awaitAggregate(loanRequests, number, SCHEDULER_TIMEOUT, found -> found.getStatus() == LoanRequestStatus.PAID_OUT);

    assertThat(as("alice")
        .getLoanRequestCase(number)
        .allowedActions()).doesNotContain(CaseAction.WITHDRAW_LOAN_REQUEST);
    assertThat(as("lea")
        .getLoanRequestCase(number)
        .allowedActions()).doesNotContain(CaseAction.WITHDRAW_LOAN_REQUEST);
    assertThatThrownBy(() -> as("alice").withdrawLoanRequest(number, new WithdrawInput(REASON)))
        .isInstanceOf(HttpClientErrorException.Conflict.class);

    final var after = loanRequests
        .findById(number)
        .orElseThrow();
    assertThat(after.getStatus()).isEqualTo(LoanRequestStatus.PAID_OUT);
    assertThat(after.getWithdrawalReason()).isNull();
    assertThat(letterOf(number + "-WITHDRAWAL_CONFIRMED-1")).isNull();

  }

  @Test
  @DisplayName("AC-38 a loan request which ended another way is refused too, and an unknown one is not found")
  void anEndedOrUnknownLoanRequestCannotBeWithdrawn() {

    final var number = requestedByAlice(new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-3051"));
    new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
      final var loanRequest = loanRequests
          .findById(number)
          .orElseThrow();
      loanRequest.setStatus(LoanRequestStatus.REJECTED);
      loanRequests.save(loanRequest);
    });

    assertThatThrownBy(() -> as("alice").withdrawLoanRequest(number, new WithdrawInput(REASON)))
        .isInstanceOf(HttpClientErrorException.Conflict.class);
    assertThatThrownBy(() -> as("alice").withdrawLoanRequest("LR-DOES-NOT-EXIST", new WithdrawInput(REASON)))
        .isInstanceOf(HttpClientErrorException.NotFound.class);

  }

  private String openCheckOf(
      final String number) {

    try {
      return as("frank")
          .openCheckContract(number)
          .taskId();
    } catch (HttpClientErrorException.NotFound notOpen) {
      return null;
    }

  }

}
