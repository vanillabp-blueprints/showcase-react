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
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;

import com.acme.bank.loanapproval.api.client.LoanApprovalApi;
import com.acme.bank.loanapproval.api.client.model.DocumentHandedIn;
import com.acme.bank.loanapproval.api.client.model.DocumentType;
import com.acme.bank.loanapproval.api.client.model.LoanRequest;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("An advisor requests a loan")
class RequestLoanIT extends ScenarioTest {

  @Autowired
  private AggregateRepository loanRequests;

  /** What the cockpit knows, read from the simulator. */
  @Autowired
  private OfficialWorkflowlistApi cockpit;

  @Autowired
  private Clock clock;

  /** The API of the module, called as the form of the start button calls it: alice is logged in. */
  private final LoanApprovalApi module = CockpitUsers.callingAs("alice", PORT);

  private static LoanRequest loanRequestOf(
      final String customerNumber,
      final String amount,
      final int termMonths) {

    return new LoanRequest(
        "alice",
        customerNumber,
        new BigDecimal(amount),
        termMonths,
        "A new kitchen",
        List.of(new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-1001")));

  }

  @Test
  @DisplayName("AC-01 a requested loan is a case with the status Requested in the case list")
  void requestedLoanIsACaseWithStatusRequested() {

    final var requested = module.requestLoan(loanRequestOf("C-100001", "25000.00", 60));

    assertThat(requested.loanRequestNumber()).matches("LR-" + LocalDate.now(clock).getYear() + "-[0-9]{6}");

    final var loanRequest = awaitAggregate(loanRequests, requested.loanRequestNumber());
    assertThat(loanRequest.getStatus()).isEqualTo(LoanRequestStatus.REQUESTED);
    assertThat(loanRequest.customerName()).isEqualTo("Jane Roe");
    assertThat(loanRequest.getRequestedBy()).isEqualTo("alice");
    assertThat(loanRequest.getAmount()).isEqualByComparingTo("25000.00");
    assertThat(loanRequest.getTermMonths()).isEqualTo(60);
    assertThat(loanRequest.getPurpose()).isEqualTo("A new kitchen");
    assertThat(loanRequest.getDocuments()).hasSize(1);
    assertThat(loanRequest.getCustomerPhone()).isNotBlank();
    assertThat(loanRequest.getCustomerEmail()).isNotBlank();
    assertThat(loanRequest.getCustomerCurrentAccount()).startsWith("AT");

    final var shown = CockpitCases.awaitCase(cockpit, requested.loanRequestNumber(), workflow -> true);
    assertThat(shown.getWorkflowModuleId()).isEqualTo("loan-approval");
    assertThat(shown.getBpmnProcessId()).isEqualTo("loan_approval");
    assertThat(shown.getEndedAt()).isNull();
    assertThat(shown.getTitle())
        .containsEntry("en", "Loan request " + requested.loanRequestNumber() + ", Jane Roe, 25,000.00 EUR")
        .containsEntry("de", "Kreditantrag " + requested.loanRequestNumber() + ", Jane Roe, 25.000,00 EUR");
    assertThat(shown.getDetails())
        .containsEntry("customer", "Jane Roe")
        .containsEntry("amount", Map.of("en", "25,000.00 EUR", "de", "25.000,00 EUR"))
        .containsEntry("status", Map.of("en", "Requested", "de", "Angefragt"))
        .containsEntry("advisor", "alice");
    assertThat(shown.getAccessibleToGroups())
        .extracting(group -> group.getId())
        .containsExactlyInAnyOrder("ADVISORS", "TEAM_LEADS", "BACK_OFFICE", "RISK_TEAM", "APPROVERS");

  }

  @Test
  @DisplayName("AC-01 the answer is promised five days after the request")
  void answerIsPromisedFiveDaysAfterTheRequest() {

    final var requested = module.requestLoan(loanRequestOf("C-100002", "5000.00", 24));

    final var loanRequest = awaitAggregate(loanRequests, requested.loanRequestNumber());
    assertThat(loanRequest.getPromisedAnswerDate()).isEqualTo(LocalDate.now(clock).plusDays(5));

  }

  @Test
  @DisplayName("AC-01 the advisor of the customer is the advisor of the case, not the one who requested")
  void advisorOfTheCustomerIsTheAdvisorOfTheCase() {

    final var requested = module.requestLoan(loanRequestOf("C-100007", "12000.00", 36));

    final var loanRequest = awaitAggregate(loanRequests, requested.loanRequestNumber());
    assertThat(loanRequest.getRequestedBy()).isEqualTo("alice");
    assertThat(loanRequest.getAdvisor()).isEqualTo("erin");

  }

  @Test
  @DisplayName("AC-01 every loan request gets the next number")
  void everyLoanRequestGetsTheNextNumber() {

    final var first = module.requestLoan(loanRequestOf("C-100001", "2000.00", 12)).loanRequestNumber();
    final var second = module.requestLoan(loanRequestOf("C-100001", "2000.00", 12)).loanRequestNumber();

    assertThat(Integer.parseInt(second.substring(8))).isEqualTo(Integer.parseInt(first.substring(8)) + 1);

  }

  static Stream<Arguments> wrongValues() {

    return Stream.of(
        Arguments.of("an amount below 1,000.00", loanRequestOf("C-100001", "999.99", 60), "amount", "OUT_OF_RANGE"),
        Arguments.of("an amount above 250,000.00", loanRequestOf("C-100001", "250000.01", 60), "amount", "OUT_OF_RANGE"),
        Arguments.of("a term of 11 months", loanRequestOf("C-100001", "25000.00", 11), "termMonths", "OUT_OF_RANGE"),
        Arguments.of("a term of 121 months", loanRequestOf("C-100001", "25000.00", 121), "termMonths", "OUT_OF_RANGE"),
        Arguments.of("a customer nobody knows", loanRequestOf("C-999999", "25000.00", 60), "customerNumber", "UNKNOWN"),
        Arguments.of("a customer number in the wrong format", loanRequestOf("100001", "25000.00", 60), "customerNumber", "WRONG_FORMAT"),
        Arguments.of("no purpose", new LoanRequest("alice", "C-100001", new BigDecimal("25000.00"), 60, " ",
            List.of(new DocumentHandedIn(DocumentType.PROOF_OF_INCOME, "ARC-1"))), "purpose", "MISSING"),
        Arguments.of("a purpose of 201 characters", new LoanRequest("alice", "C-100001", new BigDecimal("25000.00"), 60,
            "x".repeat(201), List.of(new DocumentHandedIn(DocumentType.PROOF_OF_INCOME, "ARC-1"))), "purpose", "TOO_LONG"),
        Arguments.of("no document", new LoanRequest("alice", "C-100001", new BigDecimal("25000.00"), 60, "Car", List.of()),
            "documents", "MISSING"),
        Arguments.of("a document without an archive reference", new LoanRequest("alice", "C-100001",
            new BigDecimal("25000.00"), 60, "Car", List.of(new DocumentHandedIn(DocumentType.BANK_STATEMENTS, " "))),
            "documents", "INCOMPLETE"));

  }

  @ParameterizedTest(name = "AC-02 {0} creates no case")
  @MethodSource("wrongValues")
  void wrongValueCreatesNoCaseAndSaysWhatIsWrong(
      final String description,
      final LoanRequest wrong,
      final String field,
      final String code) throws Exception {

    final var before = loanRequests.count();

    assertThatThrownBy(() -> module.requestLoan(wrong))
        .isInstanceOfSatisfying(HttpClientErrorException.BadRequest.class, refused -> {
          assertThat(refused.getResponseBodyAsString())
              .contains("\"field\":\"" + field + "\"")
              .contains("\"code\":\"" + code + "\"");
          assertThat(refused.getResponseHeaders().getContentType()).isEqualTo(MediaType.APPLICATION_JSON);
        });

    assertThat(loanRequests.count()).isEqualTo(before);

  }

  @Test
  @DisplayName("AC-02 the form names every wrong field at once")
  void formNamesEveryWrongFieldAtOnce() {

    final var wrong = new LoanRequest("alice", "C-100001", new BigDecimal("1.00"), 5, "x", List.of());

    assertThatThrownBy(() -> module.requestLoan(wrong))
        .isInstanceOfSatisfying(HttpClientErrorException.BadRequest.class, refused -> assertThat(
            refused.getResponseBodyAsString())
                .contains("\"field\":\"amount\"")
                .contains("\"field\":\"termMonths\"")
                .contains("\"field\":\"documents\""));

  }

  @Test
  @DisplayName("AC-02 the form shows the name of a customer who is found and says when there is none")
  void formShowsTheNameOfTheCustomer() {

    assertThat(module.customerOf("C-100001").name()).isEqualTo("Jane Roe");

    assertThatThrownBy(() -> module.customerOf("C-999999"))
        .isInstanceOfSatisfying(HttpClientErrorException.NotFound.class,
            unknown -> assertThat(unknown.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));

  }

  @Test
  @DisplayName("AC-07 the cockpit lists the module for an advisor and not for a user without a group")
  void moduleIsListedForAdvisorsAndNotForUsersWithoutGroup() {

    final var cockpitOfTheTest = simulator().baseUrl();

    // The module registers a moment after it started. Alice is asked first, so the check for
    // john does not pass only because nothing was registered yet.
    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> CockpitCases.modulesSeenBy(cockpitOfTheTest, "alice").contains("loan-approval"));

    assertThat(CockpitCases.modulesSeenBy(cockpitOfTheTest, "john")).doesNotContain("loan-approval");
    assertThat(CockpitCases.modulesSeenBy(cockpitOfTheTest, "lea")).contains("loan-approval");
    assertThat(CockpitCases.modulesSeenBy(cockpitOfTheTest, "grace")).contains("loan-approval");

  }

  @Test
  @DisplayName("AC-07 the module refuses a loan request from anybody who is not an advisor")
  void onlyAdvisorsMayRequestALoan() {

    final var before = loanRequests.count();
    final var request = loanRequestOf("C-100001", "25000.00", 60);

    for (final var user : new String[] { "john", "lea", "frank", "bob", "carol", "dave", "grace" }) {
      assertThatThrownBy(() -> CockpitUsers.callingAs(user, PORT).requestLoan(request))
          .as("request by %s", user)
          .isInstanceOf(HttpClientErrorException.Forbidden.class);
    }
    assertThatThrownBy(() -> CockpitUsers.callingAs(null, PORT).requestLoan(request))
        .as("request by nobody who is logged in")
        .isInstanceOf(HttpClientErrorException.Forbidden.class);

    assertThat(loanRequests.count()).isEqualTo(before);

  }

  @Test
  @DisplayName("AC-07 the requester is the user the cockpit says is logged in, whatever the form says")
  void requesterIsTheLoggedInUser() {

    final var requested = CockpitUsers
        .callingAs("erin", PORT)
        .requestLoan(new LoanRequest("alice", "C-100001", new BigDecimal("25000.00"), 60, "Car",
            List.of(new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-1001"))));

    assertThat(awaitAggregate(loanRequests, requested.loanRequestNumber()).getRequestedBy()).isEqualTo("erin");

  }

}
