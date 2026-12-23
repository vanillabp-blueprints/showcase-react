package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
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

import com.acme.bank.externalsystems.esignature.callback.client.DefaultApi;
import com.acme.bank.externalsystems.esignature.callback.client.model.EnvelopeEvent;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.simulator.testapi.client.CorrespondenceApi;
import com.acme.bank.simulator.testapi.client.ESignatureApi;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("The customer declines or does not answer and the offer expires")
class OfferEndsIT extends ScenarioTest {

  /** Jack Nosign declines. */
  private static final String JACK_NOSIGN = "C-100003";

  /** Jim Avoidance never answers. */
  private static final String JIM_AVOIDANCE = "C-100004";

  private static final BigDecimal EIGHT_THOUSAND = new BigDecimal("8000.00");

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  @Autowired
  private PlatformTransactionManager transactionManager;

  private LoanRequestsWithPublishedRates withPublishedRates;

  private final ESignatureApi eSignature = simulatorClient(ESignatureApi.class);

  private final CorrespondenceApi letters = simulatorClient(CorrespondenceApi.class);

  private final DefaultApi callback = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create("http://localhost:" + PORT + "/callbacks/e-signature")))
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

    withPublishedRates = new LoanRequestsWithPublishedRates(
        new StoredLoanRequests(loanRequests, transactionManager), loanRequests, PORT);

  }

  private boolean letterWasSent(
      final String reference) {

    try {
      return letters.letter(reference) != null;
    } catch (HttpClientErrorException.NotFound notSent) {
      return false;
    }

  }

  @Test
  @DisplayName("AC-32 a customer who declines ends the case with the status Customer declined, in the aggregate and in the cockpit")
  void aDeclinedContractEndsTheCase() {

    final var number = withPublishedRates.of(JACK_NOSIGN, EIGHT_THOUSAND);

    final var declined = awaitAggregate(loanRequests, number,
        found -> found.getStatus() == LoanRequestStatus.CUSTOMER_DECLINED);
    assertThat(declined.isOpen()).isFalse();
    assertThat(declined.getContractSignedAt()).isNull();
    final var shown = CockpitCases.awaitCase(cockpit, number, workflow -> workflow.getEndedAt() != null);
    assertThat(shown.getDetails()).containsEntry("status", Map.of("en", "Customer declined", "de", "Kunde hat abgelehnt"));

  }

  @Test
  @DisplayName("AC-32 the envelope of the customer who declined stays declined and no letter about an expired offer is sent")
  void aDeclinedContractSendsNoLetter() {

    final var number = withPublishedRates.of(JACK_NOSIGN, EIGHT_THOUSAND);

    awaitAggregate(loanRequests, number, found -> found.getStatus() == LoanRequestStatus.CUSTOMER_DECLINED);
    assertThat(eSignature
        .envelope(number + "-CONTRACT-1")
        .status()).isEqualTo("DECLINED");
    assertThat(letterWasSent(number + "-OFFER_EXPIRED")).isFalse();

  }

  @Test
  @DisplayName("AC-33 when the offer time is over the envelope is voided, the letter OFFER_EXPIRED is sent and the case ends with the status Offer expired")
  void anOfferWithoutAnswerExpires() {

    final var number = withPublishedRates.of(JIM_AVOIDANCE, EIGHT_THOUSAND);

    final var expired = awaitAggregate(loanRequests, number,
        found -> found.getStatus() == LoanRequestStatus.OFFER_EXPIRED);
    assertThat(expired.isOpen()).isFalse();
    assertThat(OffsetDateTime.now()).isAfterOrEqualTo(expired
        .getOfferExpiresAt()
        .minusSeconds(1));
    assertThat(eSignature
        .envelope(number + "-CONTRACT-1")
        .status()).isEqualTo("VOIDED");
    final var letter = letters.letter(number + "-OFFER_EXPIRED");
    assertThat(letter.template()).isEqualTo("OFFER_EXPIRED");
    assertThat(letter.recipientKind()).isEqualTo("CUSTOMER");
    assertThat(letter.recipientId()).isEqualTo(JIM_AVOIDANCE);
    assertThat(letter.timesSent()).isEqualTo(1);
    assertThat(letter.data()).containsEntry("loanRequestNumber", number);
    final var shown = CockpitCases.awaitCase(cockpit, number, workflow -> workflow.getEndedAt() != null);
    assertThat(shown.getDetails()).containsEntry("status", Map.of("en", "Offer expired", "de", "Angebot abgelaufen"));

  }

  @Test
  @DisplayName("AC-33 an answer which comes after the offer expired is taken and changes nothing")
  void anAnswerAfterTheEndChangesNothing() {

    final var number = withPublishedRates.of(JIM_AVOIDANCE, EIGHT_THOUSAND);
    final var expired = awaitAggregate(loanRequests, number,
        found -> found.getStatus() == LoanRequestStatus.OFFER_EXPIRED);
    final var reference = number + "-CONTRACT-1";

    for (final var outcome : new EnvelopeEvent.EventEnum[] { EnvelopeEvent.EventEnum.SIGNED,
        EnvelopeEvent.EventEnum.DECLINED }) {
      final var event = new EnvelopeEvent(expired.getContractEnvelopeId(), reference, outcome, OffsetDateTime.now(),
          null);
      assertThat(callback.envelopeCompleted(event).getStatusCode().value()).isEqualTo(204);
    }

    final var after = loanRequests
        .findById(number)
        .orElseThrow();
    assertThat(after.getStatus()).isEqualTo(LoanRequestStatus.OFFER_EXPIRED);
    assertThat(after.getContractSignedAt()).isNull();
    assertThat(letters
        .letter(number + "-OFFER_EXPIRED")
        .timesSent()).isEqualTo(1);

  }

}
