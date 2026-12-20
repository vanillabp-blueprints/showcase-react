package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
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
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.RiskClass;
import com.acme.bank.simulator.testapi.client.CorrespondenceApi;
import com.acme.bank.simulator.testapi.client.model.LetterRecord;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("A loan request with a low score is rejected with a letter")
class RejectLowScoreIT extends ScenarioTest {

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private PlatformTransactionManager transactionManager;

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  private final CorrespondenceApi letters = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(CorrespondenceApi.class);

  private LetterRecord awaitLetter(
      final String reference) {

    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> {
          try {
            return letters.letter(reference) != null;
          } catch (HttpClientErrorException.NotFound notSentYet) {
            return false;
          }
        });
    return letters.letter(reference);

  }

  private String rejectedRequestOfRita() {

    final var stored = new StoredLoanRequests(loanRequests, transactionManager);
    return new LoanRequestsWithCompleteDocuments(stored, PORT).of("C-100006");

  }

  @Test
  @DisplayName("AC-17 a score of 350 sends the letter LOAN_REJECTED with the reason CREDIT_SCORE_TOO_LOW")
  void theCustomerGetsTheRejectionLetter() {

    final var number = rejectedRequestOfRita();

    final var letter = awaitLetter(number + "-LOAN_REJECTED");

    assertThat(letter.template()).isEqualTo("LOAN_REJECTED");
    assertThat(letter.recipientKind()).isEqualTo("CUSTOMER");
    assertThat(letter.recipientId()).isEqualTo("C-100006");
    assertThat(letter.timesSent()).isEqualTo(1);
    assertThat(letter.data())
        .containsEntry("reason", "CREDIT_SCORE_TOO_LOW")
        .containsEntry("loanRequestNumber", number);

  }

  @Test
  @DisplayName("AC-17 the case ends with the status Rejected, in the aggregate and in the cockpit, in both languages")
  void theCaseEndsRejected() {

    final var number = rejectedRequestOfRita();

    final var loanRequest = awaitAggregate(loanRequests, number, found -> found.getStatus() == LoanRequestStatus.REJECTED);
    assertThat(loanRequest.isOpen()).isFalse();
    assertThat(loanRequest.getRiskClass()).isEqualTo(RiskClass.REJECT);
    assertThat(loanRequest.getCreditScore()).isEqualTo(350);
    final var shown = CockpitCases.awaitCase(cockpit, number, workflow -> workflow.getEndedAt() != null);
    assertThat(shown.getDetails()).containsEntry("status", Map.of("en", "Rejected", "de", "Abgelehnt"));

  }

  @Test
  @DisplayName("AC-17 there is no risk assessment and no approval: only the call and the document checks were tasks")
  void thereIsNoAssessmentAndNoApproval() {

    final var number = rejectedRequestOfRita();

    awaitAggregate(loanRequests, number, found -> found.getStatus() == LoanRequestStatus.REJECTED);
    final var stored = new StoredLoanRequests(loanRequests, transactionManager);
    assertThat(stored.tasksOf(number))
        .hasSize(3)
        .noneMatch(StoredTask::open);

  }

  @Test
  @DisplayName("AC-17 the reason of the letter is a fact of the loan request: a rejected class is CREDIT_SCORE_TOO_LOW")
  void theReasonFollowsTheRiskClass() {

    final var number = rejectedRequestOfRita();

    assertThat(awaitAggregate(loanRequests, number, found -> found.getStatus() == LoanRequestStatus.REJECTED)
        .getRejectionReason()).isEqualTo("CREDIT_SCORE_TOO_LOW");

  }

}
