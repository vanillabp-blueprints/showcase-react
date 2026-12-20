package com.acme.bank.loanapproval;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.function.Predicate;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.client.HttpClientErrorException;

import com.acme.bank.loanapproval.api.client.LoanApprovalApi;
import com.acme.bank.loanapproval.api.client.model.Change;
import com.acme.bank.loanapproval.api.client.model.ChangeAdvisorInput;
import com.acme.bank.loanapproval.api.client.model.DocumentHandedIn;
import com.acme.bank.loanapproval.api.client.model.DocumentType;
import com.acme.bank.loanapproval.api.client.model.LoanRequest;
import com.acme.bank.loanapproval.api.client.model.WithdrawInput;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanmaintenance.api.client.model.StartPortfolioReviewInput;
import com.acme.bank.loanmaintenance.model.ReviewStatus;
import com.acme.bank.loanmaintenance.register.LoanRegisterEntries;
import com.acme.bank.loanmaintenance.review.ReviewChanges;

/**
 * The history of a case: every change with the person who caused it and the moment, and "the
 * system" for what no person caused. The loan request shows it on its page, the review of a
 * portfolio keeps it for its page.
 */
@DisplayName("Every change of a case is recorded and shown on the page")
class ChangesHistoryIT extends ScenarioTest {

  private static final String JANE_ROE = "C-100001";

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private PlatformTransactionManager transactionManager;

  @Autowired
  private com.acme.bank.loanmaintenance.model.AggregateRepository reviews;

  @Autowired
  private LoanRegisterEntries register;

  @Autowired
  private ReviewChanges reviewChanges;

  /** A review which runs stops the next requested one, and a loan in the register would be reviewed: every test starts clean. */
  @BeforeEach
  void noReviewRunsAndTheRegisterIsEmpty() {

    reviews
        .findAll()
        .stream()
        .filter(review -> review.getStatus() == ReviewStatus.RUNNING)
        .forEach(review -> {
          review.setStatus(ReviewStatus.FINISHED);
          reviews.save(review);
        });
    register.deleteAll();

  }

  private static LoanApprovalApi as(
      final String user) {

    return CockpitUsers.callingAs(user, PORT);

  }

  private String requestedByAlice() {

    return as("alice")
        .requestLoan(new LoanRequest(
            "alice",
            JANE_ROE,
            new BigDecimal("25000.00"),
            60,
            "A new kitchen",
            List.of(new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-1001"))))
        .loanRequestNumber();

  }

  private List<Change> awaitChanges(
      final String number,
      final Predicate<List<Change>> condition) {

    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(250))
        .until(() -> as("alice").getLoanRequestChanges(number), condition);
    return as("alice").getLoanRequestChanges(number);

  }

  private static boolean changes(
      final Change change,
      final String field) {

    return change
        .changes()
        .stream()
        .anyMatch(each -> field.equals(each.field()));

  }

  @Test
  @DisplayName("AC-52 the request of a loan is the first change, caused by the advisor who requested it, with the moment")
  void theRequestIsTheFirstChange() {

    final var before = OffsetDateTime.now().minusSeconds(5);
    final var number = requestedByAlice();

    final var changes = awaitChanges(number, found -> !found.isEmpty());

    final var first = changes.getFirst();
    assertThat(first.by()).isEqualTo("alice");
    assertThat(first.bySystem()).isFalse();
    assertThat(first.at()).isAfter(before).isBefore(OffsetDateTime.now().plusSeconds(5));
    assertThat(first
        .changes()
        .stream()
        .filter(each -> "amount".equals(each.field()))
        .findFirst()
        .orElseThrow()
        .to()
        .en()).contains("25000");
    assertThat(first
        .changes()
        .stream()
        .filter(each -> "amount".equals(each.field()))
        .findFirst()
        .orElseThrow()
        .from()).isNull();

  }

  @Test
  @DisplayName("AC-52 a change of the advisor by the team lead shows the old and the new advisor and the team lead")
  void aChangeOfTheAdvisorNamesTheTeamLead() {

    final var number = requestedByAlice();
    awaitChanges(number, found -> !found.isEmpty());

    as("lea").changeAdvisor(number, new ChangeAdvisorInput("erin"));

    final var changes = awaitChanges(number, found -> found
        .stream()
        .anyMatch(change -> changes(change, "advisor")
            && "lea".equals(change.by())));
    final var change = changes
        .stream()
        .filter(each -> "lea".equals(each.by()) && changes(each, "advisor"))
        .findFirst()
        .orElseThrow();
    final var advisor = change
        .changes()
        .stream()
        .filter(each -> "advisor".equals(each.field()))
        .findFirst()
        .orElseThrow();
    assertThat(advisor.from().en()).isEqualTo("alice");
    assertThat(advisor.to().en()).isEqualTo("erin");

  }

  @Test
  @DisplayName("AC-52 a withdrawal shows the new status, the person who withdrew and the moment, after the earlier changes")
  void aWithdrawalShowsStatusAndPerson() {

    final var number = requestedByAlice();
    awaitChanges(number, found -> !found.isEmpty());

    as("alice").withdrawLoanRequest(number, new WithdrawInput("The customer changed his mind"));

    final var changes = awaitChanges(number, found -> found
        .stream()
        .anyMatch(change -> changes(change, "withdrawalReason")));
    final var withdrawal = changes
        .stream()
        .filter(each -> changes(each, "withdrawalReason"))
        .findFirst()
        .orElseThrow();
    assertThat(withdrawal.by()).isEqualTo("alice");
    assertThat(changes)
        .as("the changes come in the order they happened")
        .isSortedAccordingTo(java.util.Comparator.comparing(Change::at));
    final var status = withdrawal
        .changes()
        .stream()
        .filter(each -> "status".equals(each.field()))
        .findFirst()
        .orElseThrow();
    assertThat(status.to().en()).isEqualTo("Withdrawn");
    assertThat(status.to().de()).isEqualTo("Zurückgezogen");
    assertThat(withdrawal.at()).isAfterOrEqualTo(changes
        .getFirst()
        .at());

  }

  @Test
  @DisplayName("AC-52 a step no person caused, the score of the credit check, is a change of the system")
  void theScoreIsAChangeOfTheSystem() {

    final var number = new LoanRequestsWithCompleteDocuments(new StoredLoanRequests(loanRequests, transactionManager), PORT).of(JANE_ROE);

    final var changes = awaitChanges(number, found -> found
        .stream()
        .anyMatch(change -> changes(change, "creditScore")));

    final var score = changes
        .stream()
        .filter(each -> changes(each, "creditScore"))
        .findFirst()
        .orElseThrow();
    assertThat(score.bySystem()).isTrue();
    assertThat(score.by()).isNull();
    assertThat(changes
        .getFirst()
        .by()).as("the request is still the change of the advisor").isEqualTo("alice");
    assertThat(changes)
        .as("the documents the back office accepted are changes of a person as well")
        .anyMatch(change -> changes(change, "documents") && change.by() != null && !change.bySystem());

  }

  @Test
  @DisplayName("AC-52 the history is for the people who see loan requests only, an unknown loan request is not found")
  void onlyThosePeopleWhoSeeTheLoanRequestReadItsHistory() {

    final var number = requestedByAlice();

    org.assertj.core.api.Assertions
        .assertThatThrownBy(() -> as("nobody-of-the-bank").getLoanRequestChanges(number))
        .isInstanceOf(HttpClientErrorException.class);
    org.assertj.core.api.Assertions
        .assertThatThrownBy(() -> as("alice").getLoanRequestChanges("LR-1999-000000"))
        .isInstanceOf(HttpClientErrorException.NotFound.class);

  }

  @Test
  @DisplayName("AC-52 a portfolio review keeps who started it and shows what the system changed afterwards")
  void aPortfolioReviewKeepsItsChanges() {

    final var number = CockpitUsers
        .callingMaintenanceAs("grace", PORT)
        .startPortfolioReview(new StartPortfolioReviewInput("Quarterly check"))
        .reviewNumber();

    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(250))
        .until(() -> reviewChanges
            .of(number)
            .stream()
            .anyMatch(change -> change.bySystem()));

    final var changes = reviewChanges.of(number);
    assertThat(changes.getFirst().by()).isEqualTo("grace");
    assertThat(changes.getFirst().at()).isNotNull();
    assertThat(changes)
        .anyMatch(change -> change.bySystem()
            && change.by() == null);

  }

}
