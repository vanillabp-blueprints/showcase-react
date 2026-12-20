package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.externalsystems.creditrating.callback.client.model.CreditReport;
import com.acme.bank.loanapproval.creditcheck.Asker;
import com.acme.bank.loanapproval.creditcheck.CreditCheck;
import com.acme.bank.loanapproval.creditcheck.CreditCheckRepository;
import com.acme.bank.loanapproval.creditcheck.CreditCheckStatus;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.simulator.testapi.client.CreditAgencyApi;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("The credit check is a case of its own and reports a score to the loan request")
class CreditCheckIT extends ScenarioTest {

  private static final String NUMBER_OF_A_CREDIT_CHECK = "CC-[0-9]{4}-[0-9]{6}";

  /** The customer who never gets an answer from the agency: the case stays at the credit check. */
  private static final String PAULA_SLOW = "C-100005";

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private CreditCheckRepository creditChecks;

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  @Autowired
  private PlatformTransactionManager transactionManager;

  private StoredLoanRequests stored;

  private final CreditAgencyApi agency = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(CreditAgencyApi.class);

  /** What the agency calls when it has a score: the address the bank gave it in the request. */
  private final com.acme.bank.externalsystems.creditrating.callback.client.DefaultApi callback = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create("http://localhost:" + PORT + "/callbacks/credit-agency")))
      .build()
      .createClient(com.acme.bank.externalsystems.creditrating.callback.client.DefaultApi.class);

  @BeforeEach
  void readStoredLoanRequests() {

    stored = new StoredLoanRequests(loanRequests, transactionManager);

  }

  private String loanRequestWithCompleteDocuments(
      final String customerNumber) {

    return new LoanRequestsWithCompleteDocuments(stored, PORT).of(customerNumber);

  }

  private CreditCheck awaitCreditCheckOf(
      final String loanRequestNumber) {

    final var loanRequest = awaitAggregate(loanRequests, loanRequestNumber, found -> found.getCreditCheckNumber() != null);
    return awaitAggregate(creditChecks, loanRequest.getCreditCheckNumber());

  }

  private CreditReport answerOf(
      final CreditCheck creditCheck,
      final int score) {

    return new CreditReport(creditCheck.getAgencyReference(), creditCheck.getCreditCheckNumber(), score,
        OffsetDateTime.now());

  }

  @Test
  @DisplayName("AC-13 complete documents create a credit check CC-year-number which names the loan request")
  void completeDocumentsCreateACreditCheckThatNamesTheLoanRequest() {

    final var number = loanRequestWithCompleteDocuments(PAULA_SLOW);

    final var creditCheck = awaitCreditCheckOf(number);

    assertThat(creditCheck.getCreditCheckNumber()).matches(NUMBER_OF_A_CREDIT_CHECK);
    assertThat(creditCheck.getAskedBy()).isEqualTo(Asker.LOAN_REQUEST);
    assertThat(creditCheck.getAskingCaseNumber()).isEqualTo(number);
    assertThat(creditCheck.getCustomerNumber()).isEqualTo(PAULA_SLOW);
    assertThat(creditCheck.customerName()).isEqualTo("Paula Slow");

  }

  @Test
  @DisplayName("AC-13 the loan request waits with status Credit check until the score comes")
  void theLoanRequestWaitsWithStatusCreditCheck() {

    final var number = loanRequestWithCompleteDocuments(PAULA_SLOW);

    final var creditCheck = awaitAggregate(creditChecks, awaitCreditCheckOf(number).getCreditCheckNumber(),
        found -> found.getAgencyReference() != null);

    assertThat(loanRequests
        .findById(number)
        .orElseThrow()
        .getStatus()).isEqualTo(LoanRequestStatus.CREDIT_CHECK);
    assertThat(loanRequests
        .findById(number)
        .orElseThrow()
        .getCreditScore()).isNull();
    assertThat(creditCheck.getStatus()).isEqualTo(CreditCheckStatus.WAITING_FOR_AGENCY);
    assertThat(creditCheck.getScore()).isNull();
    CockpitCases.awaitCase(cockpit, number, workflow -> workflow
        .getDetails()
        .get("status")
        .toString()
        .contains("Credit check"));

  }

  @Test
  @DisplayName("AC-13 the agency is asked once, with the purpose NEW_CREDIT, and gives its reference")
  void theAgencyIsAskedOnceForANewCredit() {

    final var number = loanRequestWithCompleteDocuments(PAULA_SLOW);
    final var creditCheck = awaitAggregate(creditChecks, awaitCreditCheckOf(number).getCreditCheckNumber(),
        found -> found.getAgencyReference() != null);

    final var inquiry = agency.inquiry(creditCheck.getCreditCheckNumber());

    assertThat(inquiry.purpose()).isEqualTo("NEW_CREDIT");
    assertThat(inquiry.customerNumber()).isEqualTo(PAULA_SLOW);
    assertThat(inquiry.agencyReference()).isEqualTo(creditCheck.getAgencyReference());
    assertThat(inquiry.requestsReceived()).as("the agency was asked once").isEqualTo(1);
    assertThat(inquiry.answersTaken()).as("Paula Slow never gets an answer").isZero();

  }

  @Test
  @DisplayName("AC-13 the simulated agency answers at once with the score of the test customer (13.2) and the loan request holds it")
  void theLoanRequestHoldsTheScoreOfTheAgency() {

    final var number = loanRequestWithCompleteDocuments("C-100001");

    final var loanRequest = awaitAggregate(loanRequests, number, found -> found.getCreditScore() != null);
    final var creditCheck = awaitAggregate(creditChecks, loanRequest.getCreditCheckNumber(),
        found -> found.getStatus() == CreditCheckStatus.FINISHED);

    assertThat(loanRequest.getCreditScore()).isEqualTo(820);
    awaitAggregate(loanRequests, number, found -> found.getStatus() == LoanRequestStatus.WAITING_FOR_INTEREST_RATES);
    assertThat(creditCheck.getScore()).isEqualTo(820);
    assertThat(creditCheck.getAgencyReference()).startsWith("AG-");
    assertThat(creditCheck.getFinishedAt()).isNotNull();
    assertThat(creditCheck.getResultReportedAt()).isNotNull();

  }

  @Test
  @DisplayName("AC-13 every test customer gets the score of the table in 13.2")
  void everyTestCustomerGetsTheScoreOfTheTable() {

    final var scores = Map.of("C-100002", 680, "C-100003", 700, "C-100004", 650, "C-100006", 350, "C-100007", 520,
        "C-100008", 790);

    scores.forEach((customer, score) -> {
      final var number = loanRequestWithCompleteDocuments(customer);
      assertThat(awaitAggregate(loanRequests, number, found -> found.getCreditScore() != null).getCreditScore())
          .as("score of %s", customer)
          .isEqualTo(score);
    });

  }

  @Test
  @DisplayName("AC-13 the credit check is a case of its own in the cockpit, with a title in English and German")
  void theCreditCheckIsACaseOfItsOwnInTheCockpit() {

    final var number = loanRequestWithCompleteDocuments("C-100001");
    final var creditCheck = awaitCreditCheckOf(number);

    final var shown = CockpitCases.awaitCase(cockpit, creditCheck.getCreditCheckNumber(),
        workflow -> workflow.getEndedAt() != null);

    assertThat(shown.getWorkflowModuleId()).isEqualTo("loan-approval");
    assertThat(shown.getBpmnProcessId()).isEqualTo("credit_check");
    assertThat(shown.getTitle())
        .containsEntry("en", "Credit check " + creditCheck.getCreditCheckNumber() + ", Jane Roe")
        .containsEntry("de", "Bonitätsprüfung " + creditCheck.getCreditCheckNumber() + ", Jane Roe");
    assertThat(shown.getDetails())
        .containsEntry("customer", "Jane Roe")
        .containsEntry("status", Map.of("en", "Finished", "de", "Abgeschlossen"))
        .containsEntry("askedFor", number)
        .containsEntry("score", 820);
    assertThat(shown.getAccessibleToGroups())
        .extracting(group -> group.getId())
        .containsExactlyInAnyOrder("RISK_TEAM", "RISK_MANAGERS");

  }

  @Test
  @DisplayName("AC-13 the status of a credit check is Waiting for agency until the answer comes")
  void theCreditCheckWaitsForTheAgency() {

    final var number = loanRequestWithCompleteDocuments(PAULA_SLOW);
    final var creditCheck = awaitCreditCheckOf(number);

    final var shown = CockpitCases.awaitCase(cockpit, creditCheck.getCreditCheckNumber(), workflow -> true);

    assertThat(shown.getDetails()).containsEntry("status", Map.of("en", "Waiting for agency", "de", "Wartet auf Auskunftei"));
    assertThat(shown.getEndedAt()).isNull();

  }

  @Test
  @DisplayName("AC-13 two loan requests get two different credit check numbers")
  void everyCreditCheckGetsItsOwnNumber() {

    final var first = awaitCreditCheckOf(loanRequestWithCompleteDocuments(PAULA_SLOW));
    final var second = awaitCreditCheckOf(loanRequestWithCompleteDocuments(PAULA_SLOW));

    assertThat(first.getCreditCheckNumber()).isNotEqualTo(second.getCreditCheckNumber());
    assertThat(first.getAskingCaseNumber()).isNotEqualTo(second.getAskingCaseNumber());

  }

  @Test
  @DisplayName("AC-15 the agency sends the same answer twice and the loan request goes on once")
  void theSameAnswerTwiceChangesNothing() {

    final var number = loanRequestWithCompleteDocuments("C-100001");
    final var loanRequest = awaitAggregate(loanRequests, number, found -> found.getCreditScore() != null);
    final var first = awaitAggregate(creditChecks, loanRequest.getCreditCheckNumber(),
        found -> found.getStatus() == CreditCheckStatus.FINISHED);

    agency.answerAgain(first.getCreditCheckNumber());
    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> agency
            .inquiry(first.getCreditCheckNumber())
            .answersTaken() == 2);
    // The agency retries until the bank takes the answer. Its call was answered with 204.
    assertThat(agency
        .inquiry(first.getCreditCheckNumber())
        .lastAnswerStatus()).isEqualTo(204);

    final var again = creditChecks
        .findById(first.getCreditCheckNumber())
        .orElseThrow();
    assertThat(again.getScore()).isEqualTo(820);
    assertThat(again.getResultReportedAt()).as("the result was reported once").isEqualTo(first.getResultReportedAt());
    assertThat(again.getFinishedAt()).isEqualTo(first.getFinishedAt());
    final var loanRequestAgain = loanRequests
        .findById(number)
        .orElseThrow();
    assertThat(loanRequestAgain.getCreditScore()).isEqualTo(820);
    assertThat(loanRequestAgain.getCreditScoreReceivedAt()).isEqualTo(loanRequest.getCreditScoreReceivedAt());

  }

  @Test
  @DisplayName("AC-15 an answer which comes twice while the first one is still being taken is taken once")
  void twoAnswersAtTheSameMomentAreTakenOnce() throws Exception {

    final var number = loanRequestWithCompleteDocuments(PAULA_SLOW);
    final var waiting = awaitAggregate(creditChecks, awaitCreditCheckOf(number).getCreditCheckNumber(),
        found -> found.getAgencyReference() != null);

    try (var agencyCalls = java.util.concurrent.Executors.newFixedThreadPool(2)) {
      final var done = List.of(
          agencyCalls.submit(() -> callback.creditReportReady(answerOf(waiting, 640))),
          agencyCalls.submit(() -> callback.creditReportReady(answerOf(waiting, 640))));
      for (final var call : done) {
        assertThat(call
            .get()
            .getStatusCode()
            .value()).isEqualTo(204);
      }
    }

    final var creditCheck = awaitAggregate(creditChecks, waiting.getCreditCheckNumber(),
        found -> found.getStatus() == CreditCheckStatus.FINISHED);
    assertThat(creditCheck.getScore()).isEqualTo(640);
    assertThat(loanRequests
        .findById(number)
        .orElseThrow()
        .getCreditScore()).isEqualTo(640);

  }

  @Test
  @DisplayName("AC-15 a second answer with another score does not change the score the loan request holds")
  void aSecondAnswerWithAnotherScoreIsIgnored() {

    final var number = loanRequestWithCompleteDocuments(PAULA_SLOW);
    final var waiting = awaitAggregate(creditChecks, awaitCreditCheckOf(number).getCreditCheckNumber(),
        found -> found.getAgencyReference() != null);

    assertThat(callback
        .creditReportReady(answerOf(waiting, 610))
        .getStatusCode()
        .value()).isEqualTo(204);
    awaitAggregate(loanRequests, number, found -> found.getCreditScore() != null);
    assertThat(callback
        .creditReportReady(answerOf(waiting, 990))
        .getStatusCode()
        .value()).isEqualTo(204);

    assertThat(creditChecks
        .findById(waiting.getCreditCheckNumber())
        .orElseThrow()
        .getScore()).isEqualTo(610);
    assertThat(loanRequests
        .findById(number)
        .orElseThrow()
        .getCreditScore()).isEqualTo(610);

  }

  @Test
  @DisplayName("AC-15 an answer which names neither reference is answered with 404")
  void anAnswerOfNobodyIsAnswered404() {

    assertThatThrownBy(() -> callback.creditReportReady(
        new CreditReport("AG-00000000", "CC-1999-000000", 700, OffsetDateTime.now())))
            .isInstanceOf(HttpClientErrorException.NotFound.class);

  }

  @Test
  @DisplayName("AC-15 the agency finds the credit check by its own reference as well")
  void theAgencyFindsTheCreditCheckByItsOwnReference() {

    final var number = loanRequestWithCompleteDocuments(PAULA_SLOW);
    final var waiting = awaitAggregate(creditChecks, awaitCreditCheckOf(number).getCreditCheckNumber(),
        found -> found.getAgencyReference() != null);

    callback.creditReportReady(new CreditReport(waiting.getAgencyReference(), "CC-1999-000000", 575, OffsetDateTime.now()));

    assertThat(awaitAggregate(loanRequests, number, found -> found.getCreditScore() != null).getCreditScore())
        .isEqualTo(575);

  }

}
