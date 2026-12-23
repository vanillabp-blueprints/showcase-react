package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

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
import com.acme.bank.simulator.testapi.client.CorrespondenceApi;
import com.acme.bank.simulator.testapi.client.PartnerBankApi;
import com.acme.bank.simulator.testapi.client.model.LetterRecord;
import com.acme.bank.simulator.testapi.client.model.PartnerRequestRecord;

@DisplayName("A very large loan needs partner banks that offer in parallel")
class PartnerOffersIT extends ScenarioTest {

  /** Jane Roe: the score 820. 150,000.00 EUR is MEDIUM and very large. All three partner banks answer as in 13.3. */
  private static final String JANE_ROE = "C-100001";

  /** Nora Nopartner: the score 790, which every partner bank refuses. */
  private static final String NORA_NOPARTNER = "C-100008";

  private static final BigDecimal VERY_LARGE = new BigDecimal("150000.00");

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private PlatformTransactionManager transactionManager;

  private StoredLoanRequests stored;

  private final PartnerBankApi partnerBanks = simulatorClient(PartnerBankApi.class);

  private final CorrespondenceApi letters = simulatorClient(CorrespondenceApi.class);

  /** What a partner bank which is not the simulator calls: the callback the module offers. */
  private final DefaultApi callback = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create("http://localhost:" + PORT + "/callbacks/partner-bank")))
      .build()
      .createClient(DefaultApi.class);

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

  private LoanRequestStatus statusOf(
      final String number) {

    return loanRequests
        .findById(number)
        .orElseThrow()
        .getStatus();

  }

  /** South answers with an offer, as the partner bank would after its reminder. */
  private void southOffers(
      final String number,
      final String margin,
      final BigDecimal share,
      final LocalDate validUntil) {

    final var asked = awaitRequestOf(number, "PB-SOUTH");
    callback.partnerAnswered(new PartnerAnswer(asked.partnerReference(), asked.requestReference(),
        PartnerAnswer.AnswerEnum.OFFER, new BigDecimal(margin), share, validUntil, null));

  }

  @Test
  @DisplayName("AC-25 an approved loan of 150,000.00 EUR asks all three partner banks for a share of 75,000.00 EUR at the same time")
  void everyActivePartnerBankIsAskedForHalfTheAmount() {

    final var number = approvedLoanOf(JANE_ROE, VERY_LARGE);

    final var north = awaitRequestOf(number, "PB-NORTH");
    final var south = awaitRequestOf(number, "PB-SOUTH");
    final var east = awaitRequestOf(number, "PB-EAST");

    for (final var request : List.of(north, south, east)) {
      assertThat(request.loanRequestNumber()).isEqualTo(number);
      assertThat(request.shareAmount()).isEqualByComparingTo("75000.00");
      assertThat(request.loanAmount()).isEqualByComparingTo("150000.00");
      assertThat(request.termMonths()).isEqualTo(24);
      assertThat(request.riskClass()).isEqualTo("MEDIUM");
      assertThat(request.creditScore()).isEqualTo(820);
      assertThat(request.requestsReceived()).isEqualTo(1);
    }
    final var firstAsked = List.of(north, south, east)
        .stream()
        .map(PartnerRequestRecord::receivedAt)
        .min(OffsetDateTime::compareTo)
        .orElseThrow();
    final var lastAsked = List.of(north, south, east)
        .stream()
        .map(PartnerRequestRecord::receivedAt)
        .max(OffsetDateTime::compareTo)
        .orElseThrow();
    assertThat(Duration.between(firstAsked, lastAsked))
        .as("the three requests go out together, not one after the other")
        .isLessThan(Duration.ofSeconds(5));

  }

  @Test
  @DisplayName("AC-25 the case waits for the partner banks and keeps what each of them answered, an offer and a refusal")
  void theCaseWaitsAndKeepsEveryAnswer() {

    final var number = approvedLoanOf(JANE_ROE, VERY_LARGE);

    final var north = awaitAnswerOf(number, "PB-NORTH", PartnerAnswerStatus.OFFERED);
    final var east = awaitAnswerOf(number, "PB-EAST", PartnerAnswerStatus.REFUSED);

    assertThat(north.getFundingMarginPercent()).isEqualByComparingTo("1.10");
    assertThat(north.getShareAmount()).isEqualByComparingTo("75000.00");
    assertThat(north.isValidOffer()).isTrue();
    assertThat(east.getRefusalReason()).isNotBlank();
    assertThat(answerOf(number, "PB-SOUTH", PartnerAnswerStatus.ASKED))
        .as("South answers only after a reminder, so it is still asked")
        .isNotNull();
    assertThat(statusOf(number)).isEqualTo(LoanRequestStatus.WAITING_FOR_PARTNER_BANKS);
    assertThat(loanRequests
        .findById(number)
        .orElseThrow()
        .getPartnerBankId()).as("nobody is chosen while a partner bank can still answer").isNull();

  }

  @Test
  @DisplayName("AC-25 the best valid offer is chosen: the lowest margin, and the loan goes on to wait for the interest rates")
  void theLowestMarginOfTheValidOffersWins() {

    final var number = approvedLoanOf(JANE_ROE, VERY_LARGE);
    awaitAnswerOf(number, "PB-NORTH", PartnerAnswerStatus.OFFERED);

    southOffers(number, "0.95", new BigDecimal("75000.00"), LocalDate.now().plusDays(40));

    final var chosen = awaitAggregate(loanRequests, number, loanRequest -> loanRequest.getPartnerBankId() != null);
    assertThat(chosen.getPartnerBankId()).isEqualTo("PB-SOUTH");
    awaitAggregate(loanRequests, number, loanRequest -> loanRequest.getStatus() == LoanRequestStatus.WAITING_FOR_INTEREST_RATES);

  }

  @Test
  @DisplayName("AC-25 an offer for another share or valid for less than 30 days is not valid and does not win")
  void anInvalidOfferDoesNotWin() {

    final var number = approvedLoanOf(JANE_ROE, VERY_LARGE);
    awaitAnswerOf(number, "PB-NORTH", PartnerAnswerStatus.OFFERED);

    southOffers(number, "0.50", new BigDecimal("75000.00"), LocalDate.now().plusDays(10));

    final var chosen = awaitAggregate(loanRequests, number, loanRequest -> loanRequest.getPartnerBankId() != null);
    assertThat(chosen.getPartnerBankId()).isEqualTo("PB-NORTH");
    assertThat(awaitAnswerOf(number, "PB-SOUTH", PartnerAnswerStatus.OFFERED).isValidOffer()).isFalse();

  }

  @Test
  @DisplayName("AC-25 the same answer twice changes nothing, and an answer for an unknown request is refused with 404")
  void aRepeatedAnswerIsTakenAndAnUnknownOneRefused() {

    final var number = approvedLoanOf(JANE_ROE, VERY_LARGE);
    awaitAnswerOf(number, "PB-NORTH", PartnerAnswerStatus.OFFERED);
    final var north = awaitRequestOf(number, "PB-NORTH");

    callback.partnerAnswered(new PartnerAnswer(north.partnerReference(), north.requestReference(),
        PartnerAnswer.AnswerEnum.OFFER, new BigDecimal("0.10"), new BigDecimal("75000.00"), LocalDate.now().plusDays(90), null));

    assertThat(answerOf(number, "PB-NORTH", PartnerAnswerStatus.OFFERED).getFundingMarginPercent())
        .as("the first answer counts")
        .isEqualByComparingTo("1.10");
    assertThatThrownBy(() -> callback.partnerAnswered(new PartnerAnswer("N-0", "LR-2026-999999-PB-NORTH",
        PartnerAnswer.AnswerEnum.REFUSAL, null, null, null, "No")))
            .isInstanceOf(HttpClientErrorException.NotFound.class);

  }

  @Test
  @DisplayName("AC-28 all partner banks refuse customer C-100008 with 150,000.00 EUR: the letter LOAN_REJECTED with NO_PARTNER_BANK is sent and the case ends as Rejected")
  void noPartnerBankRejectsTheLoanWithALetter() {

    final var number = approvedLoanOf(NORA_NOPARTNER, VERY_LARGE);

    awaitAggregate(loanRequests, number, loanRequest -> loanRequest.getStatus() == LoanRequestStatus.REJECTED);

    final var letter = letterOf(number + "-LOAN_REJECTED");
    assertThat(letter.template()).isEqualTo("LOAN_REJECTED");
    assertThat(letter.data()).containsEntry("reason", "NO_PARTNER_BANK");
    assertThat(letter.recipientId()).isEqualTo(NORA_NOPARTNER);
    for (final var bank : List.of("PB-NORTH", "PB-SOUTH", "PB-EAST")) {
      assertThat(awaitAnswerOf(number, bank, PartnerAnswerStatus.REFUSED).getRefusalReason()).isNotBlank();
    }
    assertThat(loanRequests
        .findById(number)
        .orElseThrow()
        .isOpen()).isFalse();

  }

  @Test
  @DisplayName("AC-29 a loan below 100,000.00 EUR asks no partner bank and goes on to wait for the interest rates")
  void aSmallerLoanAsksNoPartnerBank() {

    final var number = new LoanRequestsWithCompleteDocuments(stored, PORT).of(JANE_ROE, new BigDecimal("99999.99"));

    awaitAggregate(loanRequests, number, loanRequest -> loanRequest.getStatus() == LoanRequestStatus.WAITING_FOR_INTEREST_RATES);

    for (final var bank : List.of("PB-NORTH", "PB-SOUTH", "PB-EAST")) {
      assertThat(requestOf(number, bank)).as("no request to " + bank).isNull();
    }
    assertThat(stored.partnerAnswersOf(number)).isEmpty();

  }

  private LetterRecord letterOf(
      final String reference) {

    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> sentLetter(reference) != null);
    return sentLetter(reference);

  }

  private LetterRecord sentLetter(
      final String reference) {

    try {
      return letters.letter(reference);
    } catch (HttpClientErrorException.NotFound notSentYet) {
      return null;
    }

  }

}
