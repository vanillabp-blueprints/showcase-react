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
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.externalsystems.interestrates.api.client.DefaultApi;
import com.acme.bank.externalsystems.interestrates.api.client.model.Publication;
import com.acme.bank.externalsystems.interestrates.api.client.model.PublicationRatesInner;
import com.acme.bank.externalsystems.interestrates.api.client.model.PublicationRatesInner.RiskClassEnum;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.rates.InterestRatePublications;
import com.acme.bank.simulator.testapi.client.TreasuryApi;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("Treasury publishes interest rates and the loan request gets its offer")
class InterestRatesIT extends ScenarioTest {

  /** The customer with the score 820: a LOW loan of 4,000.00 EUR for 24 months, which waits for the rates. */
  private static final String JANE_ROE = "C-100001";

  /** The customer with the score 680: LOW as well. */
  private static final String JOHN_SIGNING = "C-100002";

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private InterestRatePublications publications;

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  @Autowired
  private PlatformTransactionManager transactionManager;

  private StoredLoanRequests stored;

  /** The simulated treasury, which publishes the example rates of the requirement plus a shift. */
  private final TreasuryApi treasury = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(TreasuryApi.class);

  /** What a treasury which is not the simulator calls: the API the module offers. */
  private final DefaultApi bankApi = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create("http://localhost:" + PORT + "/api")))
      .build()
      .createClient(DefaultApi.class);

  @BeforeEach
  void readStoredLoanRequests() {

    stored = new StoredLoanRequests(loanRequests, transactionManager);

  }

  private static String newPublicationId() {

    return "TR-IT-" + UUID.randomUUID();

  }

  private int publish(
      final String publicationId,
      final String rateShift) {

    return treasury
        .publishInterestRates("http://localhost:" + PORT + "/api", publicationId, new BigDecimal(rateShift))
        .answeredWith();

  }

  private String loanRequestWaitingForRates(
      final String customerNumber) {

    final var number = new LoanRequestsWithCompleteDocuments(stored, PORT).of(customerNumber);
    awaitAggregate(loanRequests, number, found -> found.getStatus() == LoanRequestStatus.WAITING_FOR_INTEREST_RATES);
    return number;

  }

  private Aggregate offered(
      final String number) {

    return awaitAggregate(loanRequests, number, found -> found.getMonthlyInstalment() != null);

  }

  private void assertNoOfferFor(
      final String number) {

    await()
        .during(Duration.ofSeconds(2))
        .atMost(Duration.ofSeconds(10))
        .untilAsserted(() -> assertThat(loanRequests
            .findById(number)
            .orElseThrow()
            .getMonthlyInstalment()).isNull());

  }

  @Test
  @DisplayName("AC-30 two loan requests wait for interest rates and both go on at one publication with its rates")
  void twoWaitingLoanRequestsGoOnAtOnePublicationAndUseItsRates() {

    // The rates of an earlier publication are no reason to go on: the bank prices with a fresh rate.
    assertThat(publish(newPublicationId(), "0.00")).isEqualTo(204);
    final var first = loanRequestWaitingForRates(JANE_ROE);
    final var second = loanRequestWaitingForRates(JOHN_SIGNING);
    assertNoOfferFor(first);
    assertNoOfferFor(second);

    final var publicationId = newPublicationId();
    assertThat(publish(publicationId, "1.00")).isEqualTo(204);

    for (final var number : List.of(first, second)) {
      final var loanRequest = offered(number);
      assertThat(loanRequest.getRatesPublicationId()).isEqualTo(publicationId);
      assertThat(loanRequest.getInterestRatePercent()).isEqualByComparingTo("5.90");
      assertThat(loanRequest.getMonthlyInstalment()).isEqualByComparingTo("177.10");
    }

  }

  @Test
  @DisplayName("AC-30 a loan request which arrives after the publication waits for the next one")
  void aLoanRequestAfterThePublicationWaitsForTheNextOne() {

    assertThat(publish(newPublicationId(), "0.00")).isEqualTo(204);
    final var late = loanRequestWaitingForRates(JANE_ROE);

    assertNoOfferFor(late);

    final var next = newPublicationId();
    assertThat(publish(next, "2.00")).isEqualTo(204);

    final var loanRequest = offered(late);
    assertThat(loanRequest.getRatesPublicationId()).isEqualTo(next);
    assertThat(loanRequest.getInterestRatePercent()).isEqualByComparingTo("6.90");
    assertThat(loanRequest.getMonthlyInstalment()).isEqualByComparingTo("178.91");

  }

  @Test
  @DisplayName("AC-30 the case shows the status Waiting for interest rates in the cockpit, in both languages")
  void theCockpitShowsThatTheCaseWaitsForInterestRates() {

    final var number = loanRequestWaitingForRates(JANE_ROE);

    final var shown = CockpitCases.awaitCase(cockpit, number, workflow -> workflow
        .getDetails()
        .get("status")
        .toString()
        .contains("Waiting for interest rates"));

    assertThat(shown.getDetails().get("status").toString())
        .contains("Warten auf Zinssätze");
    assertThat(shown.getEndedAt()).isNull();

    assertThat(publish(newPublicationId(), "0.00")).isEqualTo(204);
    offered(number);

  }

  @Test
  @DisplayName("AC-30 a publication which is sent again is ignored: the rates of the first one stay")
  void aPublicationSentAgainIsIgnored() {

    final var publicationId = newPublicationId();
    assertThat(publish(publicationId, "3.00")).isEqualTo(204);
    assertThat(publish(publicationId, "5.00")).isEqualTo(204);

    final var kept = publications
        .findByPublicationId(publicationId)
        .orElseThrow();
    assertThat(kept
        .rateFor(com.acme.bank.loanapproval.model.RiskClass.LOW, 24)
        .orElseThrow()).isEqualByComparingTo("7.90");
    assertThat(publications.findAll()
        .stream()
        .filter(found -> found
            .getPublicationId()
            .equals(publicationId)))
        .hasSize(1);

  }

  @Test
  @DisplayName("AC-30 a publication with a gap in the terms is refused with 400 and nothing is kept")
  void aPublicationWithAGapIsRefused() {

    final var publicationId = newPublicationId();
    final var rates = validRates();
    rates.removeIf(rate -> rate.riskClass() == RiskClassEnum.HIGH && rate.termFromMonths() == 61);

    assertThatThrownBy(() -> bankApi.publishInterestRates(publicationOf(publicationId, rates)))
        .isInstanceOfSatisfying(HttpClientErrorException.BadRequest.class, refused -> assertThat(refused.getResponseBodyAsString())
            .contains("Risk class HIGH has no rate for terms from 61 to 120 months."));
    assertThat(publications.findByPublicationId(publicationId)).isEmpty();

  }

  @Test
  @DisplayName("AC-30 a publication with overlapping terms or without a risk class is refused with 400")
  void aPublicationWithOverlapOrWithoutARiskClassIsRefused() {

    final var overlapping = validRates();
    overlapping.add(new PublicationRatesInner(RiskClassEnum.LOW, 50, 70, new BigDecimal("5.00")));
    assertThatThrownBy(() -> bankApi.publishInterestRates(publicationOf(newPublicationId(), overlapping)))
        .isInstanceOf(HttpClientErrorException.BadRequest.class);

    final var withoutMedium = validRates();
    withoutMedium.removeIf(rate -> rate.riskClass() == RiskClassEnum.MEDIUM);
    assertThatThrownBy(() -> bankApi.publishInterestRates(publicationOf(newPublicationId(), withoutMedium)))
        .isInstanceOfSatisfying(HttpClientErrorException.BadRequest.class, refused -> assertThat(refused.getResponseBodyAsString())
            .contains("Risk class MEDIUM has no rate for terms from 12 to 120 months."));

  }

  private static Publication publicationOf(
      final String publicationId,
      final List<PublicationRatesInner> rates) {

    return new Publication(publicationId, OffsetDateTime.now(), LocalDate.now(), rates);

  }

  private static List<PublicationRatesInner> validRates() {

    return new java.util.ArrayList<>(List.of(
        new PublicationRatesInner(RiskClassEnum.LOW, 12, 60, new BigDecimal("4.90")),
        new PublicationRatesInner(RiskClassEnum.LOW, 61, 120, new BigDecimal("5.20")),
        new PublicationRatesInner(RiskClassEnum.MEDIUM, 12, 60, new BigDecimal("5.40")),
        new PublicationRatesInner(RiskClassEnum.MEDIUM, 61, 120, new BigDecimal("5.80")),
        new PublicationRatesInner(RiskClassEnum.HIGH, 12, 60, new BigDecimal("6.90")),
        new PublicationRatesInner(RiskClassEnum.HIGH, 61, 120, new BigDecimal("7.40"))));

  }

}
