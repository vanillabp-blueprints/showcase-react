package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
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

import com.acme.bank.externalsystems.correspondence.Correspondence;
import com.acme.bank.externalsystems.correspondence.Letter;
import com.acme.bank.externalsystems.correspondence.Recipient;
import com.acme.bank.externalsystems.correspondence.Template;
import com.acme.bank.externalsystems.correspondence.UnknownRecipientException;
import com.acme.bank.externalsystems.esignature.ContractSigning;
import com.acme.bank.externalsystems.esignature.ContractToSign;
import com.acme.bank.externalsystems.esignature.callback.client.DefaultApi;
import com.acme.bank.externalsystems.esignature.callback.client.model.EnvelopeEvent;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.simulator.testapi.client.CorrespondenceApi;
import com.acme.bank.simulator.testapi.client.ESignatureApi;
import com.acme.bank.simulator.testapi.client.model.EnvelopeRecord;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("The customer signs the contract")
class ContractSignedIT extends ScenarioTest {

  /** Jane Roe, 4,000.00 EUR LOW: signs at once. */
  private static final String JANE_ROE = "C-100001";

  /** Jack Nosign declines. */
  private static final String JACK_NOSIGN = "C-100003";

  /** Jim Avoidance never answers. */
  private static final String JIM_AVOIDANCE = "C-100004";

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  @Autowired
  private PlatformTransactionManager transactionManager;

  @Autowired
  private ContractSigning contractSigning;

  @Autowired
  private Correspondence correspondence;

  private LoanRequestsWithPublishedRates withPublishedRates;

  private final ESignatureApi eSignature = simulatorClient(ESignatureApi.class);

  private final CorrespondenceApi letters = simulatorClient(CorrespondenceApi.class);

  /** What an e-signature service which is not the simulator calls: the callback the module offers. */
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

  private static String documentReferenceOf(
      final String loanRequestNumber) {

    return loanRequestNumber + "-CONTRACT-1";

  }

  private EnvelopeRecord awaitEnvelope(
      final String loanRequestNumber,
      final java.util.function.Predicate<EnvelopeRecord> condition) {

    final var reference = documentReferenceOf(loanRequestNumber);
    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> {
          try {
            return condition.test(eSignature.envelope(reference));
          } catch (HttpClientErrorException.NotFound notThereYet) {
            return false;
          }
        });
    return eSignature.envelope(reference);

  }

  @Test
  @DisplayName("5.2 the contract is a PDF made by the service and sent to the e-signature service, which the customer signs")
  void theContractIsSentAsAPdfWithTheDataOfTheLoan() {

    final var number = withPublishedRates.of(JANE_ROE);

    final var envelope = awaitEnvelope(number, record -> record.envelopeId() != null);
    assertThat(envelope.documentReference()).isEqualTo(number + "-CONTRACT-1");
    assertThat(envelope.title()).isEqualTo("Loan contract " + number);
    assertThat(envelope.signerName()).isEqualTo("Jane Roe");
    assertThat(envelope.signerEmail()).isEqualTo("jane.roe@example.org");
    assertThat(envelope.language()).isEqualTo("en");
    assertThat(envelope.documentText()).startsWith("%PDF-");
    assertThat(envelope.documentText())
        .contains(number, "Jane Roe", "4,000.00 EUR", "24 months", "A new bike");

    final var loanRequest = awaitAggregate(loanRequests, number, found -> found.getContractEnvelopeId() != null);
    assertThat(loanRequest.getContractEnvelopeId()).isEqualTo(envelope.envelopeId());
    assertThat(Duration.between(envelope.expiresAt(), loanRequest.getOfferExpiresAt()).abs())
        .isLessThan(Duration.ofSeconds(1));
    assertThat(Duration.between(loanRequest.getRequestedAt(), loanRequest.getOfferExpiresAt()))
        .isGreaterThanOrEqualTo(Duration.ofSeconds(20));

  }

  @Test
  @DisplayName("5.2 AC-35 the customer signs at once, the signing date is kept and the case goes on to the check of the contract")
  void theCustomerSignsAtOnceAndTheSigningDateIsKept() {

    final var number = withPublishedRates.of(JANE_ROE);

    final var signed = awaitAggregate(loanRequests, number, found -> found.getContractSignedAt() != null);
    final var envelope = eSignature.envelope(documentReferenceOf(number));
    assertThat(envelope.status()).isEqualTo("SIGNED");
    assertThat(signed.getContractSignedAt().toLocalDate()).isEqualTo(OffsetDateTime
        .now(signed.getContractSignedAt().getOffset())
        .toLocalDate());
    assertThat(signed
        .signingDate()).isEqualTo(signed.getContractSignedAt().toLocalDate());
    assertThat(signed.getStatus()).isEqualTo(LoanRequestStatus.CHECKING_CONTRACT);

    final var shown = CockpitCases.awaitCase(cockpit, number, workflow -> workflow
        .getDetails()
        .get("status")
        .toString()
        .contains("Checking contract"));
    assertThat(shown.getEndedAt()).as("the case waits for the check of the contract").isNull();

  }

  @Test
  @DisplayName("5.2 the answer of the e-signature service twice changes nothing")
  void theCallbackTwiceChangesNothing() {

    final var number = withPublishedRates.of(JANE_ROE);
    final var signed = awaitAggregate(loanRequests, number, found -> found.getContractSignedAt() != null);
    final var reference = documentReferenceOf(number);
    assertThat(eSignature.envelope(reference).answersTaken()).isEqualTo(1);

    // The service sends the same answer again, as a real one does when it did not see the 204.
    eSignature.answerEnvelopeAgain(reference);
    final var again = eSignature.envelope(reference);
    assertThat(again.answersTaken()).isEqualTo(2);
    assertThat(again.lastAnswerStatus()).isEqualTo(204);

    // Another event for the same envelope, with another moment, changes nothing either.
    final var event = new EnvelopeEvent(signed.getContractEnvelopeId(), reference, EnvelopeEvent.EventEnum.SIGNED,
        signed.getContractSignedAt().plusDays(3), null);
    assertThat(callback.envelopeCompleted(event).getStatusCode().value()).isEqualTo(204);

    final var after = loanRequests
        .findById(number)
        .orElseThrow();
    assertThat(after.getContractSignedAt()).isEqualTo(signed.getContractSignedAt());
    assertThat(after.getStatus()).isEqualTo(signed.getStatus());
    assertThat(after.getContractEnvelopeId()).isEqualTo(signed.getContractEnvelopeId());

  }

  @Test
  @DisplayName("5.2 an event of an envelope the bank does not know is answered with 404")
  void anUnknownEnvelopeIsAnswered404() {

    final var event = new EnvelopeEvent("ENV-nobody", "LR-1999-000001-CONTRACT-1", EnvelopeEvent.EventEnum.SIGNED,
        OffsetDateTime.now(), null);

    assertThatThrownBy(() -> callback.envelopeCompleted(event))
        .isInstanceOf(HttpClientErrorException.NotFound.class);

  }

  @Test
  @DisplayName("13.2 a customer who declines signs nothing: the answer is taken and the contract has no signing date")
  void aDeclinedContractIsNotSigned() {

    final var number = withPublishedRates.of(JACK_NOSIGN);

    final var envelope = awaitEnvelope(number, record -> record.answersTaken() > 0);
    assertThat(envelope.status()).isEqualTo("DECLINED");
    assertThat(envelope.lastAnswerStatus()).isEqualTo(204);
    final var loanRequest = awaitAggregate(loanRequests, number,
        found -> found.getStatus() == LoanRequestStatus.CUSTOMER_DECLINED);
    assertThat(loanRequest.getContractSignedAt()).isNull();

  }

  @Test
  @DisplayName("13.2 5.2 a customer who never answers: the envelope stays open until the offer time, which the property sets")
  void aCustomerWhoNeverAnswersLeavesTheEnvelopeOpenUntilTheOfferTimeIsOver() {

    final var number = withPublishedRates.of(JIM_AVOIDANCE);

    final var envelope = awaitEnvelope(number, record -> record.envelopeId() != null);
    assertThat(envelope.status()).isEqualTo("SENT");
    assertThat(envelope.answersTaken()).isZero();
    final var sent = awaitAggregate(loanRequests, number, found -> found.getContractEnvelopeId() != null);
    assertThat(sent.getStatus()).isEqualTo(LoanRequestStatus.WAITING_FOR_SIGNATURE);
    assertThat(sent.getContractSignedAt()).isNull();

    // The timer of the model reads the expiry of the loan request, which comes from
    // 'loan-approval.offer-valid-for': 20 seconds here, 14 days in production.
    final var ended = CockpitCases.awaitCase(cockpit, number, workflow -> workflow.getEndedAt() != null);
    assertThat(ended
        .getEndedAt()
        .toInstant()).isAfterOrEqualTo(sent
            .getOfferExpiresAt()
            .toInstant()
            .minusSeconds(1));

  }

  @Test
  @DisplayName("12 the e-signature service voids an open envelope, and not a signed one")
  void anOpenEnvelopeCanBeVoidedAndASignedOneCannot() {

    final var open = contractOf("LR-IT-" + UUID.randomUUID(), "Jim Avoidance", "jim.avoidance@example.org");
    final var openEnvelopeId = contractSigning.send(open);

    assertThat(contractSigning.voidEnvelope(openEnvelopeId)).isTrue();
    assertThat(eSignature.envelope(open.documentReference()).status()).isEqualTo("VOIDED");
    assertThat(contractSigning.voidEnvelope(openEnvelopeId)).isTrue();

    final var signing = contractOf("LR-IT-" + UUID.randomUUID(), "John Signing", "john.signing@example.org");
    final var signedEnvelopeId = contractSigning.send(signing);
    await()
        .atMost(Duration.ofSeconds(30))
        .until(() -> "SIGNED".equals(eSignature.envelope(signing.documentReference()).status()));
    assertThat(contractSigning.voidEnvelope(signedEnvelopeId)).isFalse();

    // The same document reference is not a new envelope.
    assertThat(contractSigning.send(open)).isEqualTo(openEnvelopeId);
    assertThat(eSignature.envelope(open.documentReference()).requestsReceived()).isEqualTo(2);

  }

  private static ContractToSign contractOf(
      final String documentReference,
      final String signerName,
      final String signerEmail) {

    return new ContractToSign(
        documentReference,
        "Loan contract " + documentReference,
        "%PDF-1.4 test".getBytes(java.nio.charset.StandardCharsets.ISO_8859_1),
        new ContractToSign.Signer(signerName, signerEmail, "en"),
        OffsetDateTime.now().plusDays(1));

  }

  @Test
  @DisplayName("12 13.1 every letter goes through the correspondence port, and a letter with the same reference is sent once")
  void aLetterIsSentOnceThroughTheCorrespondencePort() {

    final var reference = "LR-IT-" + UUID.randomUUID() + "-LOAN_REJECTED";
    final var rejection = new Letter(
        reference,
        Template.LOAN_REJECTED,
        Recipient.customer("C-100006"),
        "en",
        Map.of("loanRequestNumber", "LR-IT-1", "amount", "25000.00 EUR", "reason", "CREDIT_SCORE_TOO_LOW"),
        List.of());

    final var letterId = correspondence.send(rejection);
    assertThat(correspondence.send(rejection)).isEqualTo(letterId);

    final var recorded = letters.letter(reference);
    assertThat(recorded.letterId()).isEqualTo(letterId);
    assertThat(recorded.template()).isEqualTo("LOAN_REJECTED");
    assertThat(recorded.recipientKind()).isEqualTo("CUSTOMER");
    assertThat(recorded.recipientId()).isEqualTo("C-100006");
    assertThat(recorded.language()).isEqualTo("en");
    assertThat(recorded.requestsReceived()).isEqualTo(2);
    assertThat(recorded.timesSent()).isEqualTo(1);
    assertThat(recorded.data()).containsEntry("reason", "CREDIT_SCORE_TOO_LOW");

  }

  @Test
  @DisplayName("12 the correspondence port refuses a letter to a recipient nobody knows, and a letter without the data its template needs")
  void aLetterToNobodyOrWithoutDataIsRefused() {

    final var toNobody = new Letter(
        "LR-IT-" + UUID.randomUUID(),
        Template.PLEASE_CALL_US,
        Recipient.customer("C-100099"),
        "en",
        Map.of(),
        List.of());
    assertThatThrownBy(() -> correspondence.send(toNobody))
        .isInstanceOf(UnknownRecipientException.class)
        .hasMessageContaining("C-100099");

    final var withoutReason = new Letter(
        "LR-IT-" + UUID.randomUUID(),
        Template.LOAN_REJECTED,
        Recipient.customer("C-100006"),
        "en",
        Map.of("loanRequestNumber", "LR-IT-1"),
        List.of());
    assertThatThrownBy(() -> correspondence.send(withoutReason))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessageContaining("data.reason");

  }

  @Test
  @DisplayName("12 the correspondence port sends to a partner bank and to a mailbox of the bank, with an attachment")
  void aLetterToAPartnerBankAndToAMailboxCarriesItsAttachment() {

    final var reference = "LR-IT-" + UUID.randomUUID() + "-CONTRACT_COPY-2";
    final var copy = new Letter(
        reference,
        Template.CONTRACT_COPY,
        Recipient.partnerBank("PB-SOUTH"),
        "en",
        Map.of("loanRequestNumber", "LR-IT-2"),
        List.of(new Letter.Attachment("contract.pdf", "application/pdf", new byte[] { 1, 2, 3 })));
    correspondence.send(copy);

    final var mailbox = new Letter(
        reference + "-INTERNAL",
        Template.RISK_TEAM_NEW_ASSESSMENT,
        Recipient.internalMailbox("RISK_TEAM"),
        "de",
        Map.of("loanRequestNumber", "LR-IT-2"),
        List.of());
    correspondence.send(mailbox);

    final var sentToTheBank = letters.letter(reference);
    assertThat(sentToTheBank.recipientKind()).isEqualTo("PARTNER_BANK");
    assertThat(sentToTheBank.recipientId()).isEqualTo("PB-SOUTH");
    assertThat(sentToTheBank.attachmentNames()).containsExactly("contract.pdf");
    final var sentToTheMailbox = letters.letter(reference + "-INTERNAL");
    assertThat(sentToTheMailbox.recipientKind()).isEqualTo("INTERNAL_MAILBOX");
    assertThat(sentToTheMailbox.language()).isEqualTo("de");

  }

}
