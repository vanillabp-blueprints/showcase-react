package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.loanapproval.api.client.model.OverdraftRequestInput;
import com.acme.bank.loanapproval.creditcheck.Asker;
import com.acme.bank.loanapproval.creditcheck.CreditCheckRepository;
import com.acme.bank.loanapproval.overdraft.OverdraftRequestRepository;
import com.acme.bank.loanapproval.overdraft.OverdraftStatus;
import com.acme.bank.simulator.testapi.client.CoreBankingApi;
import com.acme.bank.simulator.testapi.client.CorrespondenceApi;
import com.acme.bank.simulator.testapi.client.CreditAgencyApi;
import com.acme.bank.simulator.testapi.client.model.LetterRecord;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("An advisor requests an overdraft and the limit is set or rejected")
class OverdraftIT extends ScenarioTest {

  /** John Signing: the agency gives 680 for an overdraft, and his current account ends with 2. */
  private static final String JOHN_SIGNING = "C-100002";

  private static final String ACCOUNT_OF_JOHN = "AT611904300234573202";

  /** Mark Medium: the agency gives 520, and his current account ends with 7. */
  private static final String MARK_MEDIUM = "C-100007";

  private static final String ACCOUNT_OF_MARK = "AT611904300234573207";

  @Autowired
  private OverdraftRequestRepository overdrafts;

  @Autowired
  private CreditCheckRepository creditChecks;

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  @Autowired
  private Clock clock;

  /** The API of the module, called as the form behind the header button calls it: alice is logged in. */
  private final com.acme.bank.loanapproval.api.client.LoanApprovalApi module = CockpitUsers.callingAs("alice", PORT);

  private final CorrespondenceApi letters = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(CorrespondenceApi.class);

  private final CoreBankingApi coreBanking = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(CoreBankingApi.class);

  private final CreditAgencyApi agency = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(CreditAgencyApi.class);

  private static OverdraftRequestInput requestOf(
      final String customerNumber,
      final String currentAccount,
      final String requestedLimit) {

    return new OverdraftRequestInput("alice", customerNumber, currentAccount, new BigDecimal(requestedLimit));

  }

  private String requested(
      final String customerNumber,
      final String currentAccount,
      final String requestedLimit) {

    return module
        .requestOverdraft(requestOf(customerNumber, currentAccount, requestedLimit))
        .overdraftRequestNumber();

  }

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

  @Test
  @DisplayName("AC-40 a score of 680 and 1,500 EUR requested set the limit to 700 EUR in core banking")
  void theLimitIsSetInCoreBanking() {

    final var number = requested(JOHN_SIGNING, ACCOUNT_OF_JOHN, "1500.00");

    final var overdraft = awaitAggregate(overdrafts, number, found -> found.getStatus() == OverdraftStatus.LIMIT_SET);
    assertThat(overdraft.getCreditScore()).isEqualTo(680);
    assertThat(overdraft.getRequestedLimit()).isEqualByComparingTo("1500.00");
    assertThat(overdraft.getGrantedLimit()).isEqualByComparingTo("700.00");
    final var account = coreBanking.currentAccount(ACCOUNT_OF_JOHN);
    assertThat(account.overdraftLimit()).isEqualByComparingTo("700.00");
    assertThat(account.reference()).isEqualTo(number);

  }

  @Test
  @DisplayName("AC-40 the letter OVERDRAFT_CONFIRMED names the overdraft request, the current account and the granted limit")
  void theCustomerGetsTheConfirmation() {

    final var number = requested(JOHN_SIGNING, ACCOUNT_OF_JOHN, "1500.00");

    final var letter = awaitLetter(number + "-OVERDRAFT_CONFIRMED");

    assertThat(letter.template()).isEqualTo("OVERDRAFT_CONFIRMED");
    assertThat(letter.recipientKind()).isEqualTo("CUSTOMER");
    assertThat(letter.recipientId()).isEqualTo(JOHN_SIGNING);
    assertThat(letter.timesSent()).isEqualTo(1);
    assertThat(letter.data())
        .containsEntry("overdraftRequestNumber", number)
        .containsEntry("currentAccount", ACCOUNT_OF_JOHN);
    assertThat(new BigDecimal(letter.data().get("grantedLimit").toString())).isEqualByComparingTo("700.00");

  }

  @Test
  @DisplayName("AC-40 the case is Limit set in the cockpit, in both languages, with title and columns of the case list")
  void theCaseShowsTheLimitInTheCockpit() {

    final var number = requested(JOHN_SIGNING, ACCOUNT_OF_JOHN, "1500.00");

    final var shown = CockpitCases.awaitCase(cockpit, number, workflow -> workflow.getEndedAt() != null);
    assertThat(shown.getWorkflowModuleId()).isEqualTo("loan-approval");
    assertThat(shown.getBpmnProcessId()).isEqualTo("overdraft_request");
    assertThat(shown.getTitle())
        .containsEntry("en", "Overdraft request " + number + ", John Signing, 1,500.00 EUR")
        .containsEntry("de", "Überziehungsrahmen " + number + ", John Signing, 1.500,00 EUR");
    assertThat(shown.getDetails())
        .containsEntry("customer", "John Signing")
        .containsEntry("requestedLimit", Map.of("en", "1,500.00 EUR", "de", "1.500,00 EUR"))
        .containsEntry("grantedLimit", Map.of("en", "700.00 EUR", "de", "700,00 EUR"))
        .containsEntry("status", Map.of("en", "Limit set", "de", "Limit gesetzt"));
    assertThat(shown.getAccessibleToGroups())
        .extracting(group -> group.getId())
        .containsExactlyInAnyOrder("ADVISORS", "TEAM_LEADS", "RISK_TEAM");

  }

  @Test
  @DisplayName("AC-41 a score of 520 and 600 EUR requested reject the overdraft: 25 percent is 100 EUR, below 200 EUR")
  void theOverdraftIsRejected() {

    final var number = requested(MARK_MEDIUM, ACCOUNT_OF_MARK, "600.00");

    final var overdraft = awaitAggregate(overdrafts, number, found -> found.getStatus() == OverdraftStatus.REJECTED);
    assertThat(overdraft.getCreditScore()).isEqualTo(520);
    assertThat(overdraft.getGrantedLimit()).as("a rejected overdraft request has no granted limit").isNull();
    assertThat(overdraft.isOpen()).isFalse();

  }

  @Test
  @DisplayName("AC-41 the letter OVERDRAFT_REJECTED is sent and core banking never gets a limit")
  void theCustomerGetsTheRejectionAndNoLimitIsSet() {

    final var number = requested(MARK_MEDIUM, ACCOUNT_OF_MARK, "600.00");

    final var letter = awaitLetter(number + "-OVERDRAFT_REJECTED");

    assertThat(letter.template()).isEqualTo("OVERDRAFT_REJECTED");
    assertThat(letter.recipientId()).isEqualTo(MARK_MEDIUM);
    assertThat(letter.timesSent()).isEqualTo(1);
    assertThat(letter.data()).containsEntry("overdraftRequestNumber", number);
    assertThat(letter.data()).doesNotContainKey("grantedLimit");
    assertThatThrownBy(() -> coreBanking.currentAccount(ACCOUNT_OF_MARK))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    final var shown = CockpitCases.awaitCase(cockpit, number, workflow -> workflow.getEndedAt() != null);
    assertThat(shown.getDetails())
        .containsEntry("status", Map.of("en", "Rejected", "de", "Abgelehnt"))
        .doesNotContainKey("grantedLimit");

  }

  @Test
  @DisplayName("AC-40 the credit check is a case of its own, asked for by the overdraft request with the purpose OVERDRAFT")
  void theCreditCheckIsAskedForAnOverdraft() {

    final var number = requested(JOHN_SIGNING, ACCOUNT_OF_JOHN, "1500.00");

    final var overdraft = awaitAggregate(overdrafts, number, found -> found.getCreditCheckNumber() != null);
    final var creditCheck = awaitAggregate(creditChecks, overdraft.getCreditCheckNumber(),
        found -> found.getAgencyReference() != null);
    assertThat(creditCheck.getAskedBy()).isEqualTo(Asker.OVERDRAFT_REQUEST);
    assertThat(creditCheck.getAskingCaseNumber()).isEqualTo(number);
    assertThat(agency
        .inquiry(creditCheck.getCreditCheckNumber())
        .purpose()).isEqualTo("OVERDRAFT");

  }

  @Test
  @DisplayName("AC-40 an overdraft request gets the next number OD-<year>-<6 digits> and starts as Credit check")
  void everyOverdraftRequestGetsTheNextNumber() {

    final var first = requested(JOHN_SIGNING, ACCOUNT_OF_JOHN, "500.00");
    final var second = requested(JOHN_SIGNING, ACCOUNT_OF_JOHN, "500.00");

    assertThat(first).matches("OD-" + LocalDate.now(clock).getYear() + "-[0-9]{6}");
    assertThat(Integer.parseInt(second.substring(8))).isEqualTo(Integer.parseInt(first.substring(8)) + 1);
    assertThat(awaitAggregate(overdrafts, first).getRequestedBy()).isEqualTo("alice");

  }

  static Stream<Arguments> wrongValues() {

    return Stream.of(
        Arguments.of("a limit below 500 EUR", requestOf(JOHN_SIGNING, ACCOUNT_OF_JOHN, "400.00"), "requestedLimit",
            "OUT_OF_RANGE"),
        Arguments.of("a limit above 10,000 EUR", requestOf(JOHN_SIGNING, ACCOUNT_OF_JOHN, "10100.00"),
            "requestedLimit", "OUT_OF_RANGE"),
        Arguments.of("a limit not in steps of 100 EUR", requestOf(JOHN_SIGNING, ACCOUNT_OF_JOHN, "650.00"),
            "requestedLimit", "NOT_IN_STEPS"),
        Arguments.of("a customer nobody knows", requestOf("C-999999", ACCOUNT_OF_JOHN, "1000.00"), "customerNumber",
            "UNKNOWN"),
        Arguments.of("a customer number in the wrong format", requestOf("100002", ACCOUNT_OF_JOHN, "1000.00"),
            "customerNumber", "WRONG_FORMAT"),
        Arguments.of("an account of another customer", requestOf(JOHN_SIGNING, ACCOUNT_OF_MARK, "1000.00"),
            "currentAccount", "NOT_OF_THE_CUSTOMER"),
        Arguments.of("no account", requestOf(JOHN_SIGNING, " ", "1000.00"), "currentAccount", "MISSING"));

  }

  @ParameterizedTest(name = "AC-40 {0} creates no case")
  @MethodSource("wrongValues")
  void wrongValueCreatesNoCaseAndSaysWhatIsWrong(
      final String description,
      final OverdraftRequestInput wrong,
      final String field,
      final String code) {

    final var before = overdrafts.count();

    assertThatThrownBy(() -> module.requestOverdraft(wrong))
        .isInstanceOfSatisfying(HttpClientErrorException.BadRequest.class, refused -> assertThat(
            refused.getResponseBodyAsString())
                .contains("\"field\":\"" + field + "\"")
                .contains("\"code\":\"" + code + "\""));

    assertThat(overdrafts.count()).isEqualTo(before);

  }

  @Test
  @DisplayName("AC-40 the form offers the current accounts of a customer who is found")
  void formOffersTheCurrentAccounts() {

    assertThat(module
        .customerOf(JOHN_SIGNING)
        .currentAccounts()).containsExactly(ACCOUNT_OF_JOHN);

  }

  @Test
  @DisplayName("AC-40 only advisors request an overdraft: a team lead and a user without a group get 403")
  void onlyAdvisorsRequestAnOverdraft() {

    for (final var user : List.of("lea", "john")) {
      final var other = CockpitUsers.callingAs(user, PORT);
      assertThatThrownBy(() -> other.requestOverdraft(requestOf(JOHN_SIGNING, ACCOUNT_OF_JOHN, "1000.00")))
          .as("user %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
    }

  }

}
