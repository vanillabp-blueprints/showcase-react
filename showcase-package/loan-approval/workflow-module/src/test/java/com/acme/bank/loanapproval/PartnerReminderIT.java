package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDate;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.externalsystems.partneroffer.callback.client.DefaultApi;
import com.acme.bank.externalsystems.partneroffer.callback.client.model.PartnerAnswer;
import com.acme.bank.loanapproval.api.client.model.ApprovalDecision;
import com.acme.bank.loanapproval.api.client.model.ApproveLoanInput;
import com.acme.bank.loanapproval.api.client.model.AssessRiskInput;
import com.acme.bank.loanapproval.api.client.model.Recommendation;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.PartnerAnswerStatus;
import com.acme.bank.loanapproval.model.PartnerBankAnswer;
import com.acme.bank.simulator.testapi.client.PartnerBankApi;
import com.acme.bank.simulator.testapi.client.model.PartnerRequestRecord;

@DisplayName("A partner bank is reminded and a missing answer is recorded")
class PartnerReminderIT extends ScenarioTest {

  /** Jane Roe: the score 820. 150,000.00 EUR is MEDIUM and very large. All three partner banks answer as in 13.3. */
  private static final String JANE_ROE = "C-100001";

  private static final BigDecimal VERY_LARGE = new BigDecimal("150000.00");

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private PlatformTransactionManager transactionManager;

  private StoredLoanRequests stored;

  private final PartnerBankApi partnerBanks = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(PartnerBankApi.class);

  /** What a partner bank which is not the simulator calls: the callback the module offers. */
  private final DefaultApi callback = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create("http://localhost:" + PORT + "/callbacks/partner-bank")))
      .build()
      .createClient(DefaultApi.class);

  @BeforeEach
  void prepare() {

    stored = new StoredLoanRequests(loanRequests, transactionManager);

  }

  @AfterEach
  void everyPartnerBankSpeaksAgain() {

    partnerBanks.unsilencePartnerBank("PB-SOUTH");

  }

  /** Bob assesses the risk, Dave approves: the loan request goes on to the partner banks. */
  private String approvedLoanOf(
      final String customerNumber,
      final BigDecimal amount) {

    final var number = new LoanRequestsWithCompleteDocuments(stored, PORT).of(customerNumber, amount);
    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> openTaskOf(number, "bob", true) != null);
    CockpitUsers
        .callingAs("bob", PORT)
        .completeAssessRisk(number, openTaskOf(number, "bob", true),
            new AssessRiskInput(Recommendation.APPROVE, "A mortgage on the flat", "Stable income"));
    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> openTaskOf(number, "dave", false) != null);
    CockpitUsers
        .callingAs("dave", PORT)
        .completeApproveLoan(number, openTaskOf(number, "dave", false), new ApproveLoanInput(ApprovalDecision.APPROVE, null));
    return number;

  }

  private String openTaskOf(
      final String number,
      final String user,
      final boolean assessment) {

    try {
      final var api = CockpitUsers.callingAs(user, PORT);
      return assessment
          ? api.openAssessRisk(number).taskId()
          : api.openApproveLoan(number).taskId();
    } catch (HttpClientErrorException.NotFound notOpen) {
      return null;
    }

  }

  private PartnerRequestRecord requestOf(
      final String number,
      final String partnerBankId) {

    try {
      return partnerBanks.partnerRequest(number + "-" + partnerBankId);
    } catch (HttpClientErrorException.NotFound notAsked) {
      return null;
    }

  }

  private PartnerRequestRecord awaitRequestOf(
      final String number,
      final String partnerBankId) {

    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> requestOf(number, partnerBankId) != null);
    return requestOf(number, partnerBankId);

  }

  private PartnerBankAnswer awaitAnswerOf(
      final String number,
      final String partnerBankId,
      final PartnerAnswerStatus status) {

    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> answerOf(number, partnerBankId, status) != null);
    return answerOf(number, partnerBankId, status);

  }

  private PartnerBankAnswer answerOf(
      final String number,
      final String partnerBankId,
      final PartnerAnswerStatus status) {

    return stored
        .partnerAnswersOf(number)
        .stream()
        .filter(answer -> answer
            .getPartnerBankId()
            .equals(partnerBankId))
        .filter(answer -> answer.getStatus() == status)
        .findFirst()
        .orElse(null);

  }

  @Test
  @DisplayName("AC-26 PB-SOUTH gets one reminder after the waiting time, answers after it with 0.95 % and is chosen, and the refusal of PB-EAST is kept")
  void southIsRemindedOnceAndChosen() {

    final var number = approvedLoanOf(JANE_ROE, VERY_LARGE);

    awaitAnswerOf(number, "PB-NORTH", PartnerAnswerStatus.OFFERED);
    awaitAnswerOf(number, "PB-EAST", PartnerAnswerStatus.REFUSED);
    assertThat(awaitRequestOf(number, "PB-SOUTH").remindersReceived())
        .as("nobody reminds a partner bank before the waiting time is over")
        .isZero();
    assertThat(awaitRequestOf(number, "PB-NORTH").remindersReceived())
        .as("North answered at once and is not reminded")
        .isZero();

    final var south = awaitAnswerOf(number, "PB-SOUTH", PartnerAnswerStatus.OFFERED);

    assertThat(south.getFundingMarginPercent()).isEqualByComparingTo("0.95");
    assertThat(south.isValidOffer()).isTrue();
    assertThat(south.getRemindedAt()).as("the reminder is kept on the row").isNotNull();
    final var chosen = awaitAggregate(loanRequests, number, loanRequest -> loanRequest.getPartnerBankId() != null);
    assertThat(chosen.getPartnerBankId()).isEqualTo("PB-SOUTH");
    assertThat(awaitRequestOf(number, "PB-SOUTH").remindersReceived()).isEqualTo(1);
    assertThat(awaitRequestOf(number, "PB-EAST").remindersReceived()).isZero();
    assertThat(answerOf(number, "PB-EAST", PartnerAnswerStatus.REFUSED).getRefusalReason()).isNotBlank();
    awaitAggregate(loanRequests, number, loanRequest -> loanRequest.getStatus() == LoanRequestStatus.WAITING_FOR_INTEREST_RATES);

  }

  @Test
  @DisplayName("AC-26 a partner bank which has answered before the waiting time is over is not reminded")
  void anAnsweredPartnerBankIsNotReminded() {

    final var number = approvedLoanOf(JANE_ROE, VERY_LARGE);
    awaitAnswerOf(number, "PB-NORTH", PartnerAnswerStatus.OFFERED);
    final var south = awaitRequestOf(number, "PB-SOUTH");
    callback.partnerAnswered(new PartnerAnswer(south.partnerReference(), south.requestReference(),
        PartnerAnswer.AnswerEnum.OFFER, new BigDecimal("0.97"), new BigDecimal("75000.00"), LocalDate.now().plusDays(40), null));

    awaitAggregate(loanRequests, number, loanRequest -> loanRequest.getPartnerBankId() != null);

    assertThat(answerOf(number, "PB-SOUTH", PartnerAnswerStatus.OFFERED).getRemindedAt()).isNull();
    assertThat(awaitRequestOf(number, "PB-SOUTH").remindersReceived()).isZero();

  }

  @Test
  @DisplayName("AC-27 a partner bank which has not answered when the deadline is over is recorded as missing, a later answer is refused with 409 and does not count")
  void aMissingAnswerIsRecordedAndALaterOneRefused() {

    partnerBanks.silencePartnerBank("PB-SOUTH");
    final var number = approvedLoanOf(JANE_ROE, VERY_LARGE);

    final var missing = awaitAnswerOf(number, "PB-SOUTH", PartnerAnswerStatus.MISSING);

    assertThat(missing.getAnsweredAt()).as("the moment the answer was given up").isNotNull();
    assertThat(missing.getFundingMarginPercent()).isNull();
    assertThat(awaitRequestOf(number, "PB-SOUTH").remindersReceived()).as("one reminder and no second one").isEqualTo(1);
    final var chosen = awaitAggregate(loanRequests, number, loanRequest -> loanRequest.getPartnerBankId() != null);
    assertThat(chosen.getPartnerBankId()).as("without South the best of the others").isEqualTo("PB-NORTH");

    final var south = awaitRequestOf(number, "PB-SOUTH");
    assertThatThrownBy(() -> callback.partnerAnswered(new PartnerAnswer(south.partnerReference(), south.requestReference(),
        PartnerAnswer.AnswerEnum.OFFER, new BigDecimal("0.10"), new BigDecimal("75000.00"), LocalDate.now().plusDays(90), null)))
            .isInstanceOf(HttpClientErrorException.Conflict.class);
    assertThat(answerOf(number, "PB-SOUTH", PartnerAnswerStatus.MISSING)).as("the answer does not count").isNotNull();
    assertThat(loanRequests
        .findById(number)
        .orElseThrow()
        .getPartnerBankId()).isEqualTo("PB-NORTH");

  }

}
