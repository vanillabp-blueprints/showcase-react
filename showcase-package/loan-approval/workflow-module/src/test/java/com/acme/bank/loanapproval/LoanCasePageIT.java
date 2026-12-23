package com.acme.bank.loanapproval;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.function.Predicate;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.HttpClientErrorException;

import com.acme.bank.loanapproval.api.client.LoanApprovalApi;
import com.acme.bank.loanapproval.api.client.model.CheckContractInput;
import com.acme.bank.loanapproval.api.client.model.DocumentHandedIn;
import com.acme.bank.loanapproval.api.client.model.DocumentType;
import com.acme.bank.loanapproval.api.client.model.LoanRequest;
import com.acme.bank.loanapproval.api.client.model.ProcessHistory;
import com.acme.bank.loanapproval.api.client.model.WithdrawInput;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.ApprovalDecision;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.PartnerBankAnswer;
import com.acme.bank.loanapproval.model.Recommendation;
import com.acme.bank.loanapproval.model.usertask.ApproveLoanTaskData;
import com.acme.bank.loanapproval.model.usertask.AssessRiskTaskData;
import com.acme.bank.loanapproval.model.usertask.Task;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

/**
 * The page of a loan request: everything it shows, its process, and the end of a case. The
 * durations of the properties are seconds here, as in the other tests which end a loan request.
 */
@DisplayName("The case page of a loan request shows everything and its process")
class LoanCasePageIT extends ScenarioTest {

  private static final String JANE_ROE = "C-100001";

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  @Autowired
  private PlatformTransactionManager transactionManager;

  private static LoanApprovalApi as(
      final String user) {

    return CockpitUsers.callingAs(user, PORT);

  }

  private StoredLoanRequests stored() {

    return new StoredLoanRequests(loanRequests, transactionManager);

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

  private ProcessHistory awaitHistory(
      final String number,
      final Predicate<ProcessHistory> condition) {

    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(250))
        .until(() -> as("alice").getProcessHistory(number, null), condition);
    return as("alice").getProcessHistory(number, null);

  }

  /** A loan the customer signed and the back office checked: the process goes on to the payout. */
  private String paidOutLoan() {

    final var number = new LoanRequestsWithPublishedRates(stored(), loanRequests, PORT).of(JANE_ROE, new BigDecimal("9999.99"));
    final var frank = CockpitUsers.callingAs("frank", PORT);
    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> openCheckOf(number) != null);
    frank.completeCheckContract(number, openCheckOf(number), new CheckContractInput(true, true));
    awaitAggregate(loanRequests, number, SCHEDULER_TIMEOUT, found -> found.getStatus() == LoanRequestStatus.PAID_OUT);
    return number;

  }

  private String openCheckOf(
      final String number) {

    try {
      return CockpitUsers
          .callingAs("frank", PORT)
          .openCheckContract(number)
          .taskId();
    } catch (HttpClientErrorException.NotFound notOpen) {
      return null;
    }

  }

  @Test
  @DisplayName("AC-39 a loan request which was paid out shows its end time and the final status Paid out")
  void aPaidOutLoanShowsEndTimeAndFinalStatus() {

    final var number = paidOutLoan();

    final var ended = CockpitCases.awaitCase(cockpit, number, workflow -> workflow.getEndedAt() != null);
    final var page = as("alice").getLoanRequestCase(number);
    assertThat(page
        .status()
        .en()).isEqualTo("Paid out");
    assertThat(ended.getEndedAt()).as("the end time the page shows").isNotNull();
    final var history = awaitHistory(number, found -> found.endTime() != null);
    assertThat(history.endTime()).as("the process ended as well").isNotNull();
    assertThat(history
        .elements()
        .stream()
        .anyMatch(element -> "End_LoanPaidOut".equals(element.elementId()))).as("the last step is in the history").isTrue();

  }

  @Test
  @DisplayName("11.5 a loan request which was paid out shows rate, instalment, signing date, end of the withdrawal period and loan account")
  void aPaidOutLoanShowsWhatTheLoanBecame() {

    final var number = paidOutLoan();

    final var page = as("alice").getLoanRequestCase(number);
    final var stored = awaitAggregate(loanRequests, number, found -> found.getLoanAccountNumber() != null);
    assertThat(page.loanAccountNumber()).isEqualTo(stored.getLoanAccountNumber()).startsWith("LA-");
    assertThat(page.interestRatePercent()).isEqualByComparingTo(stored.getInterestRatePercent());
    assertThat(page.monthlyInstalment()).isEqualByComparingTo(stored.getMonthlyInstalment());
    assertThat(page.signedOn()).isEqualTo(stored.signingDate());
    assertThat(page.withdrawalPeriodEndsAt()).isEqualTo(stored.getWithdrawalPeriodEndsAt());
    assertThat(page.paidOutAt()).isNotNull();
    assertThat(page.creditScore()).isEqualTo(820);
    assertThat(page.riskClass().en()).isEqualTo("Low");
    assertThat(page.allowedActions())
        .as("a paid out loan can be withdrawn no more")
        .doesNotContain(com.acme.bank.loanapproval.api.client.model.CaseAction.WITHDRAW_LOAN_REQUEST);

  }

  @Test
  @DisplayName("AC-39 a withdrawn loan request shows its end time and the final status Withdrawn")
  void aWithdrawnLoanShowsEndTimeAndFinalStatus() {

    final var number = requestedByAlice();

    as("alice").withdrawLoanRequest(number, new WithdrawInput("The customer changed his mind"));

    final var ended = CockpitCases.awaitCase(cockpit, number, workflow -> workflow.getEndedAt() != null);
    assertThat(ended.getEndedAt()).isNotNull();
    assertThat(as("alice")
        .getLoanRequestCase(number)
        .status()
        .en()).isEqualTo("Withdrawn");
    final var history = awaitHistory(number, found -> found.endTime() != null);
    assertThat(history.endTime()).isAfterOrEqualTo(history.startTime());

  }

  @Test
  @DisplayName("11.5 the process: the diagram is the BPMN of the case and the history tells the step where the case stands")
  void theProcessShowsWhereTheCaseStands() throws Exception {

    final var number = requestedByAlice();

    final var definitions = as("alice").getProcessDefinitions(number, null);
    assertThat(definitions).isNotEmpty();
    assertThat(definitions.getFirst().bpmnProcessId()).as("the engine may prefix the id with the module").endsWith("loan_approval");
    assertThat(definitions.getFirst().usedByElements()).as("the model the case itself runs on").isNullOrEmpty();
    final var xml = new String(as("alice")
        .getProcessDiagram(number, null)
        .getContentAsByteArray(), StandardCharsets.UTF_8);
    assertThat(xml)
        .contains("Task_CallCustomer")
        .contains("BPMNDiagram");

    final var history = awaitHistory(number, found -> found
        .elements()
        .stream()
        .anyMatch(element -> "Task_CallCustomer".equals(element.elementId())));
    assertThat(history.startTime()).isNotNull();
    assertThat(history.endTime()).as("the case goes on").isNull();
    final var start = history
        .elements()
        .stream()
        .filter(element -> "Start_LoanRequested".equals(element.elementId()))
        .findFirst()
        .orElseThrow();
    assertThat(start.startTime()).isNotNull();
    assertThat(start.endTime()).as("a step the case passed has start and end").isNotNull();
    final var waiting = history
        .elements()
        .stream()
        .filter(element -> "Task_CallCustomer".equals(element.elementId()))
        .findFirst()
        .orElseThrow();
    assertThat(waiting.endTime()).as("the step where the case stands has no end").isNull();

  }

  @Test
  @DisplayName("11.5 the process is shown to those who see loan requests only, and an unknown loan request is not found")
  void theProcessIsNotForEverybody() {

    final var number = requestedByAlice();

    assertThatThrownBy(() -> as("john").getProcessHistory(number, null))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThatThrownBy(() -> as("john").getProcessDiagram(number, null))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThatThrownBy(() -> as("john").getProcessDefinitions(number, null))
        .isInstanceOf(HttpClientErrorException.Forbidden.class);
    assertThatThrownBy(() -> as("alice").getProcessHistory("LR-0000-000000", null))
        .isInstanceOf(HttpClientErrorException.NotFound.class);
    assertThatThrownBy(() -> as("alice").getProcessDiagram("LR-0000-000000", null))
        .isInstanceOf(HttpClientErrorException.NotFound.class);

  }

  @Test
  @DisplayName("11.5 risk assessment, approval and partner bank answers are shown once there are some")
  void assessmentApprovalAndPartnerAnswersAreShownOnceDone() {

    final var number = "LR-IT-CASE-" + System.nanoTime();
    new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
      final var loan = Aggregate
          .builder()
          .loanRequestNumber(number)
          .status(LoanRequestStatus.WAITING_FOR_APPROVAL)
          .advisor("alice")
          .customerNumber(JANE_ROE)
          .customerFirstName("Jane")
          .customerLastName("Roe")
          .customerPhone("+43 660 1000001")
          .amount(new BigDecimal("150000.00"))
          .termMonths(120)
          .purpose("A house")
          .promisedAnswerDate(LocalDate.now())
          .build();
      final var offered = PartnerBankAnswer.asked("RQ-" + number + "-N", "PB-NORTH", "P-1", java.time.OffsetDateTime.now());
      offered.takeOffer(new BigDecimal("0.80"), new BigDecimal("75000.00"), LocalDate.now().plusDays(10), true,
          java.time.OffsetDateTime.now());
      final var refused = PartnerBankAnswer.asked("RQ-" + number + "-S", "PB-SOUTH", "P-2", java.time.OffsetDateTime.now());
      refused.takeRefusal("No capacity", java.time.OffsetDateTime.now());
      loan.addPartnerAnswer(offered);
      loan.addPartnerAnswer(refused);
      loan.takePartnerChoice("PB-NORTH");
      final var assessment = Task.opened("T-ASSESS-" + number, AssessRiskTaskData.empty());
      assessment.complete(new AssessRiskTaskData(Recommendation.APPROVE, "A mortgage", "Solid income"), "grace");
      loan.addTask(assessment);
      final var approval = Task.opened("T-APPROVE-" + number, ApproveLoanTaskData.empty());
      approval.complete(new ApproveLoanTaskData(ApprovalDecision.APPROVE, "Fine"), "frank");
      loan.addTask(approval);
      loanRequests.save(loan);
    });

    final var page = as("alice").getLoanRequestCase(number);

    assertThat(page.riskAssessment().assessedBy()).isEqualTo("grace");
    assertThat(page.riskAssessment().recommendation().name()).isEqualTo("APPROVE");
    assertThat(page.riskAssessment().collateral()).isEqualTo("A mortgage");
    assertThat(page.riskAssessment().comment()).isEqualTo("Solid income");
    assertThat(page.approval().decidedBy()).isEqualTo("frank");
    assertThat(page.approval().decision().name()).isEqualTo("APPROVE");
    assertThat(page.approval().reason()).isEqualTo("Fine");
    assertThat(page.partnerAnswers()).hasSize(2);
    final var north = page
        .partnerAnswers()
        .stream()
        .filter(answer -> "PB-NORTH".equals(answer.partnerBankId()))
        .findFirst()
        .orElseThrow();
    assertThat(north.status().name()).isEqualTo("OFFERED");
    assertThat(north.shareAmount()).isEqualByComparingTo("75000.00");
    assertThat(north.chosen()).isTrue();
    final var south = page
        .partnerAnswers()
        .stream()
        .filter(answer -> "PB-SOUTH".equals(answer.partnerBankId()))
        .findFirst()
        .orElseThrow();
    assertThat(south.status().name()).isEqualTo("REFUSED");
    assertThat(south.refusalReason()).isEqualTo("No capacity");
    assertThat(south.chosen()).isFalse();

  }

  @Test
  @DisplayName("11.5 nothing about assessment, approval, partner banks, rate or payout is shown before it exists")
  void nothingIsShownBeforeItExists() {

    final var number = requestedByAlice();

    final var page = as("alice").getLoanRequestCase(number);

    assertThat(page.riskAssessment()).isNull();
    assertThat(page.approval()).isNull();
    assertThat(page.partnerAnswers()).isEmpty();
    assertThat(page.interestRatePercent()).isNull();
    assertThat(page.monthlyInstalment()).isNull();
    assertThat(page.signedOn()).isNull();
    assertThat(page.withdrawalPeriodEndsAt()).isNull();
    assertThat(page.loanAccountNumber()).isNull();

  }

}
