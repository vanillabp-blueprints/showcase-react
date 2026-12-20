package com.acme.bank.loanapproval;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.client.HttpClientErrorException;

import com.acme.bank.loanapproval.api.client.LoanApprovalApi;
import com.acme.bank.loanapproval.api.client.model.Asker;
import com.acme.bank.loanapproval.api.client.model.OverdraftRequestInput;
import com.acme.bank.loanapproval.api.client.model.ScoreSource;
import com.acme.bank.loanapproval.creditcheck.CreditCheck;
import com.acme.bank.loanapproval.creditcheck.CreditCheckRepository;
import com.acme.bank.loanapproval.creditcheck.CreditCheckStatus;
import com.acme.bank.loanapproval.overdraft.OverdraftRequestRepository;
import com.acme.bank.loanapproval.overdraft.OverdraftStatus;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

/**
 * The case pages of an overdraft request and a credit check, and what the cockpit lists about them.
 * The page of a portfolio review is in the same test of the module loan-maintenance.
 */
@DisplayName("Overdraft, credit check and portfolio review have their case pages and columns")
class OtherCasePagesIT extends ScenarioTest {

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

  private static LoanApprovalApi as(
      final String user) {

    return CockpitUsers.callingAs(user, PORT);

  }

  private String requested(
      final String customerNumber,
      final String currentAccount,
      final String requestedLimit) {

    return as("alice")
        .requestOverdraft(new OverdraftRequestInput("alice", customerNumber, currentAccount, new BigDecimal(requestedLimit)))
        .overdraftRequestNumber();

  }

  private CreditCheck creditCheckAskedBy(
      final String overdraftRequestNumber) {

    final var overdraft = awaitAggregate(overdrafts, overdraftRequestNumber, found -> found.getCreditCheckNumber() != null);
    return awaitAggregate(creditChecks, overdraft.getCreditCheckNumber(),
        found -> found.getStatus() == CreditCheckStatus.FINISHED);

  }

  @Test
  @DisplayName("AC-39 an overdraft request with a limit set shows its end time, the final status Limit set and the granted limit")
  void anOverdraftWithALimitShowsEndTimeAndFinalStatus() {

    final var number = requested(JOHN_SIGNING, ACCOUNT_OF_JOHN, "1500.00");

    awaitAggregate(overdrafts, number, found -> found.getStatus() == OverdraftStatus.LIMIT_SET);
    final var ended = CockpitCases.awaitCase(cockpit, number, workflow -> workflow.getEndedAt() != null);
    final var page = as("alice").getOverdraftRequestCase(number);
    assertThat(ended.getEndedAt()).as("the end time the page shows").isNotNull();
    assertThat(page.status().en()).isEqualTo("Limit set");
    assertThat(page.status().de()).isEqualTo("Limit gesetzt");
    assertThat(page.overdraftRequestNumber()).isEqualTo(number);
    assertThat(page.customerName()).isEqualTo("John Signing");
    assertThat(page.customerNumber()).isEqualTo(JOHN_SIGNING);
    assertThat(page.currentAccount()).isEqualTo(ACCOUNT_OF_JOHN);
    assertThat(page.requestedLimit()).isEqualByComparingTo("1500.00");
    assertThat(page.creditScore()).isEqualTo(680);
    assertThat(page.grantedLimit()).isEqualByComparingTo("700.00");

  }

  @Test
  @DisplayName("AC-39 a rejected overdraft request shows its end time, the final status Rejected and no granted limit")
  void aRejectedOverdraftShowsEndTimeAndFinalStatus() {

    final var number = requested(MARK_MEDIUM, ACCOUNT_OF_MARK, "600.00");

    awaitAggregate(overdrafts, number, found -> found.getStatus() == OverdraftStatus.REJECTED);
    final var ended = CockpitCases.awaitCase(cockpit, number, workflow -> workflow.getEndedAt() != null);
    final var page = as("alice").getOverdraftRequestCase(number);
    assertThat(ended.getEndedAt()).isNotNull();
    assertThat(page.status().en()).isEqualTo("Rejected");
    assertThat(page.grantedLimit()).isNull();
    assertThat(page.creditScore()).isEqualTo(520);

  }

  @Test
  @DisplayName("11.5 the overdraft request page is for those who see overdraft requests, and an unknown one is not found")
  void theOverdraftPageIsNotForEverybody() {

    final var number = requested(JOHN_SIGNING, ACCOUNT_OF_JOHN, "1500.00");

    assertThat(as("lea").getOverdraftRequestCase(number).overdraftRequestNumber()).isEqualTo(number);
    assertThat(as("bob").getOverdraftRequestCase(number).overdraftRequestNumber()).isEqualTo(number);
    assertThatThrownBy(() -> as("john").getOverdraftRequestCase(number))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThatThrownBy(() -> as("grace").getOverdraftRequestCase(number))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThatThrownBy(() -> as("alice").getOverdraftRequestCase("OD-0000-000000"))
        .isInstanceOf(HttpClientErrorException.NotFound.class);

  }

  @Test
  @DisplayName("AC-39 a credit check which finished shows its end time, the final status Finished, score and source")
  void aCreditCheckShowsEndTimeAndFinalStatus() {

    final var number = requested(JOHN_SIGNING, ACCOUNT_OF_JOHN, "1500.00");
    final var creditCheck = creditCheckAskedBy(number);

    final var ended = CockpitCases.awaitCase(cockpit, creditCheck.getCreditCheckNumber(),
        workflow -> workflow.getEndedAt() != null);
    final var page = as("bob").getCreditCheckCase(creditCheck.getCreditCheckNumber());
    assertThat(ended.getEndedAt()).isNotNull();
    assertThat(page.status().en()).isEqualTo("Finished");
    assertThat(page.askedBy()).isEqualTo(Asker.OVERDRAFT_REQUEST);
    assertThat(page.askingCaseNumber()).isEqualTo(number);
    assertThat(page.score()).isEqualTo(680);
    assertThat(page.scoreSource()).isEqualTo(ScoreSource.AGENCY);
    assertThat(page.agencyReference()).isNotBlank();

  }

  @Test
  @DisplayName("7 the credit check page links to the asking case for a user who sees that case")
  void theCreditCheckLinksToTheAskingCaseOfAnUserWhoSeesIt() {

    final var number = requested(JOHN_SIGNING, ACCOUNT_OF_JOHN, "1500.00");
    final var creditCheck = creditCheckAskedBy(number);
    final var asking = CockpitCases.awaitCase(cockpit, number, workflow -> true);

    final var page = as("bob").getCreditCheckCase(creditCheck.getCreditCheckNumber());

    assertThat(page.askingCaseWorkflowId())
        .as("the risk team sees overdraft requests, so the page names the case in the cockpit")
        .isEqualTo(asking.getId());

  }

  @Test
  @DisplayName("7 the credit check page has no link to the asking case for a user who does not see that case")
  void theCreditCheckHasNoLinkForAnUserWhoDoesNotSeeTheAskingCase() {

    final var number = requested(JOHN_SIGNING, ACCOUNT_OF_JOHN, "1500.00");
    final var creditCheck = creditCheckAskedBy(number);
    CockpitCases.awaitCase(cockpit, number, workflow -> true);

    final var page = as("grace").getCreditCheckCase(creditCheck.getCreditCheckNumber());

    assertThat(page.askingCaseNumber()).as("the number is shown anyway").isEqualTo(number);
    assertThat(page.askingCaseWorkflowId())
        .as("risk managers do not see overdraft requests")
        .isNull();

  }

  @Test
  @DisplayName("11.5 the case list of a credit check has customer, asked for, status and score, the one of an overdraft request customer, limits and status")
  void theCaseListColumnsAreReported() {

    final var number = requested(JOHN_SIGNING, ACCOUNT_OF_JOHN, "1500.00");
    final var creditCheck = creditCheckAskedBy(number);

    final var overdraft = CockpitCases.awaitCase(cockpit, number, workflow -> workflow.getEndedAt() != null);
    final var check = CockpitCases.awaitCase(cockpit, creditCheck.getCreditCheckNumber(),
        workflow -> workflow.getEndedAt() != null);

    assertThat(check.getDetails())
        .containsKeys("customer", "askedFor", "status", "score")
        .containsEntry("askedFor", number)
        .containsEntry("score", 680);
    assertThat(overdraft.getDetails()).containsKeys("customer", "requestedLimit", "grantedLimit", "status");

  }

}
