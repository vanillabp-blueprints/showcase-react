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

import com.acme.bank.loanapproval.api.client.LoanApprovalApi;
import com.acme.bank.loanapproval.api.client.model.CheckContractInput;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.usertask.CheckContractTaskData;
import com.acme.bank.simulator.testapi.client.CorrespondenceApi;
import com.acme.bank.simulator.testapi.client.model.LetterRecord;

import io.vanillabp.cockpit.devshell.simulator.api.client.SimulatorApi;
import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("The back office checks the contract and the copies are sent")
class ContractCopiesIT extends ScenarioTest {

  /** Jane Roe, 4,000.00 EUR LOW: signs at once. */
  private static final String JANE_ROE = "C-100001";

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  @Autowired
  private PlatformTransactionManager transactionManager;

  private LoanRequestsWithPublishedRates withPublishedRates;

  private StoredLoanRequests stored;

  private final CorrespondenceApi letters = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(CorrespondenceApi.class);

  private final SimulatorApi cockpitReports = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(SimulatorApi.class);

  @BeforeEach
  void prepare() {

    stored = new StoredLoanRequests(loanRequests, transactionManager);
    withPublishedRates = new LoanRequestsWithPublishedRates(stored, loanRequests, PORT);

  }

  private static LoanApprovalApi as(
      final String user) {

    return CockpitUsers.callingAs(user, PORT);

  }

  /** The customer signs at once, and the task "Check contract" opens. Returns the number and the id of the task. */
  private record SignedLoan(
      String number,
      String taskId) {
  }

  private SignedLoan signedLoanOf(
      final String customerNumber) {

    final var number = withPublishedRates.of(customerNumber);
    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> openCheckContractOf(number) != null);
    return new SignedLoan(number, openCheckContractOf(number));

  }

  private String openCheckContractOf(
      final String number) {

    try {
      return as("frank")
          .openCheckContract(number)
          .taskId();
    } catch (HttpClientErrorException.NotFound notOpen) {
      return null;
    }

  }

  private static final CheckContractInput BOTH_CHECKED = new CheckContractInput(true, true);

  private LetterRecord awaitLetter(
      final String reference) {

    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> letterOf(reference) != null);
    return letterOf(reference);

  }

  private LetterRecord letterOf(
      final String reference) {

    try {
      return letters.letter(reference);
    } catch (HttpClientErrorException.NotFound notSentYet) {
      return null;
    }

  }

  private void choosePartnerBank(
      final String number,
      final String partnerBankId) {

    new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
      final var loanRequest = loanRequests
          .findById(number)
          .orElseThrow();
      loanRequest.setPartnerBankId(partnerBankId);
      loanRequests.save(loanRequest);
    });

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

  @Test
  @DisplayName("11.3 a signed contract opens the task Check contract and the status is Checking contract")
  void aSignedContractOpensTheCheck() {

    final var signed = signedLoanOf(JANE_ROE);

    final var loanRequest = loanRequests
        .findById(signed.number())
        .orElseThrow();
    assertThat(loanRequest.getStatus()).isEqualTo(LoanRequestStatus.CHECKING_CONTRACT);
    assertThat(loanRequest.getContractSignedAt()).isNotNull();
    final var shown = CockpitCases.awaitCase(cockpit, signed.number(), workflow -> workflow
        .getDetails()
        .get("status")
        .toString()
        .contains("Checking contract"));
    assertThat(shown.getEndedAt()).as("the case waits for the clerk").isNull();

  }

  @Test
  @DisplayName("11.2 a Check contract task is for the back office, assigned to nobody, due two days later, titled for the customer")
  void theTaskIsForTheBackOffice() {

    final var signed = signedLoanOf(JANE_ROE);

    final var report = awaitReport(signed.taskId(), found -> found.get("details") != null);

    assertThat(report)
        .containsEntry("candidateGroups", List.of("BACK_OFFICE"))
        .containsEntry("notificationDelivery", "USER_CONFIG")
        .containsEntry("title", Map.of(
            "en", "Check the signed contract of Jane Roe",
            "de", "Unterschriebenen Vertrag von Jane Roe prüfen"));
    assertThat(report.get("assignee")).isNull();
    assertThat(OffsetDateTime.parse((String) report.get("dueDate")))
        .isCloseTo(OffsetDateTime.now().plusDays(2), within(1, ChronoUnit.MINUTES));
    @SuppressWarnings("unchecked")
    final var details = (Map<String, Object>) report.get("details");
    assertThat(details)
        .containsEntry("customer", "Jane Roe")
        .containsEntry("amount", Map.of("en", "4,000.00 EUR", "de", "4.000,00 EUR"));

  }

  @Test
  @DisplayName("11.3 the form shows customer, amount, term, rate, instalment, partner bank and signing date, and keeps a draft with the task only")
  void theFormShowsTheContractAndKeepsADraft() {

    final var signed = signedLoanOf(JANE_ROE);
    final var number = signed.number();

    final var form = as("frank").getCheckContractForm(number, signed.taskId());
    assertThat(form.customerName()).isEqualTo("Jane Roe");
    assertThat(form.amount()).isEqualByComparingTo("4000.00");
    assertThat(form.termMonths()).isEqualTo(24);
    assertThat(form.interestRatePercent()).isNotNull();
    assertThat(form.monthlyInstalment()).isNotNull();
    assertThat(form.partnerBankId()).isNull();
    assertThat(form.signingDate()).isEqualTo(loanRequests
        .findById(number)
        .orElseThrow()
        .signingDate());
    assertThat(form.signatureMatches()).isFalse();
    assertThat(form.allPagesSigned()).isFalse();

    as("frank").saveCheckContractDraft(number, signed.taskId(), new CheckContractInput(true, false));

    final var reopened = as("frank").getCheckContractForm(number, signed.taskId());
    assertThat(reopened.signatureMatches()).isTrue();
    assertThat(reopened.allPagesSigned()).isFalse();
    assertThat(stored
        .taskOf(number, signed.taskId())
        .orElseThrow()
        .data()).isEqualTo(new CheckContractTaskData(true, false));
    assertThat(stored
        .taskOf(number, signed.taskId())
        .orElseThrow()
        .open()).as("a draft completes nothing").isTrue();

  }

  @Test
  @DisplayName("11.3 both checkboxes are required: the task stays open until the signature matches and all pages are signed")
  void bothCheckboxesAreRequired() {

    final var signed = signedLoanOf(JANE_ROE);
    final var number = signed.number();
    final var frank = as("frank");

    assertRefused(() -> frank.completeCheckContract(number, signed.taskId(), new CheckContractInput(false, false)),
        "signatureMatches", "allPagesSigned");
    assertRefused(() -> frank.completeCheckContract(number, signed.taskId(), new CheckContractInput(true, false)),
        "allPagesSigned");
    assertRefused(() -> frank.completeCheckContract(number, signed.taskId(), new CheckContractInput(null, true)),
        "signatureMatches");

    assertThat(openCheckContractOf(number)).as("nothing was completed").isEqualTo(signed.taskId());

  }

  private static void assertRefused(
      final org.assertj.core.api.ThrowableAssert.ThrowingCallable call,
      final String... fields) {

    assertThatThrownBy(call)
        .isInstanceOfSatisfying(HttpClientErrorException.BadRequest.class, refused -> {
          for (final var field : fields) {
            assertThat(refused.getResponseBodyAsString())
                .contains("\"field\":\"" + field + "\"")
                .contains("\"code\":\"MISSING\"");
          }
        });

  }

  @Test
  @DisplayName("11.2 only the back office reads, saves or completes the form")
  void onlyTheBackOfficeWorksOnTheForm() {

    final var signed = signedLoanOf(JANE_ROE);
    final var number = signed.number();

    for (final var user : new String[] { "alice", "lea", "john", "bob", "carol" }) {
      final var notBackOffice = as(user);
      assertThatThrownBy(() -> notBackOffice.openCheckContract(number))
          .as("find as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
      assertThatThrownBy(() -> notBackOffice.getCheckContractForm(number, signed.taskId()))
          .as("read as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
      assertThatThrownBy(() -> notBackOffice.saveCheckContractDraft(number, signed.taskId(), BOTH_CHECKED))
          .as("save as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
      assertThatThrownBy(() -> notBackOffice.completeCheckContract(number, signed.taskId(), BOTH_CHECKED))
          .as("complete as %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
    }
    assertThatThrownBy(() -> as(null).getCheckContractForm(number, signed.taskId()))
        .as("read by nobody who is logged in")
        .isInstanceOf(HttpClientErrorException.Forbidden.class);

    assertThat(openCheckContractOf(number)).isEqualTo(signed.taskId());

  }

  @Test
  @DisplayName("11.3 a task which is unknown or of another loan request is not found, and a done task is read only")
  void aTaskWhichIsNotOpenIsNotFound() {

    final var signed = signedLoanOf(JANE_ROE);
    final var number = signed.number();
    final var frank = as("frank");

    assertThatThrownBy(() -> frank.getCheckContractForm(number, "unknown"))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    assertThatThrownBy(() -> frank.getCheckContractForm("LR-1999-000001", signed.taskId()))
        .isInstanceOf(HttpClientErrorException.NotFound.class);

    frank.completeCheckContract(number, signed.taskId(), BOTH_CHECKED);

    assertThat(frank
        .getCheckContractForm(number, signed.taskId())
        .readOnly()).as("a done task can be read, not changed").isTrue();
    assertThatThrownBy(() -> frank.completeCheckContract(number, signed.taskId(), BOTH_CHECKED))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    assertThatThrownBy(() -> frank.openCheckContract(number))
        .isInstanceOf(HttpClientErrorException.NotFound.class);

  }

  @Test
  @DisplayName("AC-34 without a partner bank one copy goes to the customer, with the contract attached")
  void withoutAPartnerBankOneCopyGoesToTheCustomer() {

    final var signed = signedLoanOf(JANE_ROE);
    final var number = signed.number();

    as("frank").completeCheckContract(number, signed.taskId(), BOTH_CHECKED);

    final var copy = awaitLetter(number + "-CONTRACT_COPY-1");
    assertThat(copy.template()).isEqualTo("CONTRACT_COPY");
    assertThat(copy.recipientKind()).isEqualTo("CUSTOMER");
    assertThat(copy.recipientId()).isEqualTo(JANE_ROE);
    assertThat(copy.language()).isEqualTo("en");
    assertThat(copy.data()).containsEntry("loanRequestNumber", number);
    assertThat(copy.attachmentNames()).containsExactly("contract.pdf");
    assertThat(copy.timesSent()).isEqualTo(1);
    final var ended = CockpitCases.awaitCase(cockpit, number, workflow -> workflow.getEndedAt() != null);
    assertThat(ended.getEndedAt()).isNotNull();
    assertThat(letterOf(number + "-CONTRACT_COPY-2")).as("no partner bank, no second copy").isNull();
    assertThat(stored
        .taskOf(number, signed.taskId())
        .orElseThrow()
        .completedBy()).isEqualTo("frank");
    assertThat(stored
        .taskOf(number, signed.taskId())
        .orElseThrow()
        .data()).isEqualTo(new CheckContractTaskData(true, true));

  }

  @Test
  @DisplayName("AC-34 with a chosen partner bank two copies are sent one after the other: the customer first, then the partner bank")
  void withAPartnerBankTwoCopiesAreSentOneAfterTheOther() {

    final var signed = signedLoanOf(JANE_ROE);
    final var number = signed.number();
    choosePartnerBank(number, "PB-SOUTH");

    as("frank").completeCheckContract(number, signed.taskId(), BOTH_CHECKED);

    final var toTheCustomer = awaitLetter(number + "-CONTRACT_COPY-1");
    final var toThePartnerBank = awaitLetter(number + "-CONTRACT_COPY-2");
    assertThat(toTheCustomer.recipientKind()).isEqualTo("CUSTOMER");
    assertThat(toTheCustomer.recipientId()).isEqualTo(JANE_ROE);
    assertThat(toThePartnerBank.template()).isEqualTo("CONTRACT_COPY");
    assertThat(toThePartnerBank.recipientKind()).isEqualTo("PARTNER_BANK");
    assertThat(toThePartnerBank.recipientId()).isEqualTo("PB-SOUTH");
    assertThat(toThePartnerBank.attachmentNames()).containsExactly("contract.pdf");
    assertThat(toThePartnerBank.data()).containsEntry("loanRequestNumber", number);
    assertThat(toTheCustomer.sequenceNumber())
        .as("the customer's copy left the service before the partner bank's")
        .isLessThan(toThePartnerBank.sequenceNumber());
    assertThat(toTheCustomer.timesSent()).isEqualTo(1);
    assertThat(toThePartnerBank.timesSent()).isEqualTo(1);
    CockpitCases.awaitCase(cockpit, number, workflow -> workflow.getEndedAt() != null);

  }

}
