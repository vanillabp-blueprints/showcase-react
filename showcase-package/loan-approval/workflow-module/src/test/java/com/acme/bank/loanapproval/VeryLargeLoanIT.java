package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Duration;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.loanapproval.api.client.model.AssessRiskInput;
import com.acme.bank.loanapproval.api.client.model.Recommendation;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.simulator.testapi.client.CorrespondenceApi;
import com.acme.bank.simulator.testapi.client.model.LetterRecord;

@DisplayName("The head of lending is told about a very large loan")
class VeryLargeLoanIT extends ScenarioTest {

  /** Mark Medium: the score 520. 150,000.00 EUR is HIGH and very large. */
  private static final String MARK_MEDIUM = "C-100007";

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private PlatformTransactionManager transactionManager;

  private StoredLoanRequests stored;

  private final CorrespondenceApi letters = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(CorrespondenceApi.class);

  @BeforeEach
  void prepare() {

    stored = new StoredLoanRequests(loanRequests, transactionManager);

  }

  /** A loan request with the task "Assess risk" open. */
  private record Assessment(
      String number,
      String taskId) {
  }

  private Assessment assessmentOf(
      final BigDecimal amount) {

    final var number = new LoanRequestsWithCompleteDocuments(stored, PORT).of(MARK_MEDIUM, amount);
    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> openAssessRiskOf(number) != null);
    return new Assessment(number, openAssessRiskOf(number));

  }

  private String openAssessRiskOf(
      final String number) {

    try {
      return CockpitUsers
          .callingAs("bob", PORT)
          .openAssessRisk(number)
          .taskId();
    } catch (HttpClientErrorException.NotFound notOpen) {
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

  private LetterRecord letterOf(
      final String reference) {

    try {
      return letters.letter(reference);
    } catch (HttpClientErrorException.NotFound notSentYet) {
      return null;
    }

  }

  @Test
  @DisplayName("AC-21 a loan of 150,000.00 EUR sends HEAD_OF_LENDING_VERY_LARGE_LOAN to the mailbox HEAD_OF_LENDING while Assess risk is still open")
  void theHeadOfLendingGetsTheMailWhileTheRiskIsAssessed() {

    final var assessment = assessmentOf(new BigDecimal("150000.00"));

    final var mail = awaitLetter(assessment.number() + "-HEAD_OF_LENDING_VERY_LARGE_LOAN");

    assertThat(mail.template()).isEqualTo("HEAD_OF_LENDING_VERY_LARGE_LOAN");
    assertThat(mail.recipientKind()).isEqualTo("INTERNAL_MAILBOX");
    assertThat(mail.recipientId()).isEqualTo("HEAD_OF_LENDING");
    assertThat(mail.timesSent()).isEqualTo(1);
    assertThat(mail.data())
        .containsEntry("loanRequestNumber", assessment.number())
        .containsEntry("customer", "Mark Medium")
        .containsEntry("amount", "150000.00 EUR");
    assertThat(openAssessRiskOf(assessment.number()))
        .as("the task Assess risk is still open")
        .isEqualTo(assessment.taskId());
    assertThat(loanRequests
        .findById(assessment.number())
        .orElseThrow()
        .getStatus()).as("the mail changes nothing about the case").isEqualTo(LoanRequestStatus.RISK_ASSESSMENT);

  }

  @Test
  @DisplayName("AC-21 the risk assessment goes on at the same time: the team also got its mail and completes the task, the head of lending is told once")
  void theRiskAssessmentGoesOnAtTheSameTime() {

    final var assessment = assessmentOf(new BigDecimal("150000.00"));
    awaitLetter(assessment.number() + "-HEAD_OF_LENDING_VERY_LARGE_LOAN");

    assertThat(awaitLetter(assessment.number() + "-RISK_TEAM_NEW_ASSESSMENT").timesSent()).isEqualTo(1);
    CockpitUsers
        .callingAs("bob", PORT)
        .completeAssessRisk(assessment.number(), assessment.taskId(),
            new AssessRiskInput(Recommendation.APPROVE, "A mortgage on the flat", "Stable income"));

    assertThat(stored
        .taskOf(assessment.number(), assessment.taskId())
        .orElseThrow()
        .open()).isFalse();
    assertThat(letterOf(assessment.number() + "-HEAD_OF_LENDING_VERY_LARGE_LOAN").timesSent()).isEqualTo(1);

  }

  @Test
  @DisplayName("AC-21 a loan below 100,000.00 EUR tells the head of lending nothing")
  void aSmallerLoanTellsTheHeadOfLendingNothing() {

    final var assessment = assessmentOf(new BigDecimal("99999.99"));
    awaitLetter(assessment.number() + "-RISK_TEAM_NEW_ASSESSMENT");

    assertThat(letterOf(assessment.number() + "-HEAD_OF_LENDING_VERY_LARGE_LOAN")).isNull();

  }

}
