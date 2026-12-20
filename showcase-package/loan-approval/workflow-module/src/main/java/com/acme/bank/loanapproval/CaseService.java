package com.acme.bank.loanapproval;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.loanapproval.LoanRequestRefusedException.Problem;
import com.acme.bank.loanapproval.creditcheck.UnknownCreditCheckException;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.DocumentHandedIn;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.PartnerBankAnswer;
import com.acme.bank.loanapproval.model.usertask.ApproveLoanTaskData;
import com.acme.bank.loanapproval.model.usertask.AssessRiskTaskData;
import com.acme.bank.loanapproval.model.usertask.CallCustomerTaskData;
import com.acme.bank.loanapproval.model.usertask.Task;
import com.acme.bank.loanapproval.model.usertask.TaskData;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the case page: what it shows about a loan request and the actions on the
 * whole case. It never touches VanillaBP: the process is reached through {@link Workflow}.
 */
@Slf4j
@org.springframework.stereotype.Service
@Transactional
public class CaseService {

  /** The name of the field with the new advisor, in the problems the page gets back. */
  static final String ADVISOR = "advisor";

  /** The name of the field with the registered documents, in the problems the page gets back. */
  static final String DOCUMENTS = "documents";

  /** The name of the field with the reason of a withdrawal, in the problems the page gets back. */
  static final String REASON = "reason";

  /** The longest reason of a withdrawal, which is what the column of the loan request takes. */
  static final int REASON_LENGTH = 1000;

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private Clock clock;

  @Autowired
  private Workflow workflow;

  /**
   * The number of the credit check the loan request asked for.
   *
   * @param loanRequestNumber The number of the loan request.
   * @return The number of the credit check.
   * @throws UnknownLoanRequestException If there is no such loan request.
   * @throws UnknownCreditCheckException If the loan request has not asked for a credit check yet.
   */
  @Transactional(readOnly = true)
  public String creditCheckNumberOf(
      final String loanRequestNumber) {

    final var creditCheckNumber = loanRequestOf(loanRequestNumber).getCreditCheckNumber();
    if (creditCheckNumber == null) {
      throw new UnknownCreditCheckException(loanRequestNumber);
    }
    return creditCheckNumber;

  }

  /**
   * The loan request as the case page shows it, with the actions the user may do.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param groups            The groups of the user who looks at the case.
   * @return What the page shows.
   * @throws UnknownLoanRequestException If there is no such loan request.
   */
  @Transactional(readOnly = true)
  public CaseView caseOf(
      final String loanRequestNumber,
      final Set<String> groups) {

    final var loanRequest = loanRequestOf(loanRequestNumber);
    return new CaseView(
        loanRequest.getLoanRequestNumber(),
        loanRequest.customerName(),
        loanRequest.getCustomerNumber(),
        loanRequest.getCustomerPhone(),
        loanRequest.getAdvisor(),
        loanRequest.getAmount(),
        loanRequest.getTermMonths(),
        loanRequest.getPurpose(),
        loanRequest.getStatus(),
        loanRequest.getPromisedAnswerDate(),
        loanRequest.getCreditScore(),
        loanRequest.getRiskClass(),
        List.copyOf(loanRequest.getDocuments()),
        loanRequest.getInterestRatePercent(),
        loanRequest.getMonthlyInstalment(),
        loanRequest.signingDate(),
        loanRequest.getWithdrawalPeriodEndsAt(),
        loanRequest.getLoanAccountNumber(),
        loanRequest.getPaidOutAt(),
        riskAssessmentOf(loanRequest),
        approvalOf(loanRequest),
        partnerAnswersOf(loanRequest),
        allowedActions(loanRequest, groups));

  }

  /**
   * "Change advisor": the case gets the new advisor and the team lead is recorded as the person
   * who caused it. If "Call customer" is open, the process takes that task away and opens a new
   * one, which the cockpit assigns to the new advisor.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param newAdvisor        The user name of the new advisor.
   * @param user              The team lead who changes the advisor.
   * @throws UnknownLoanRequestException If there is no such loan request.
   * @throws LoanRequestEndedException   If the case has ended.
   * @throws LoanRequestRefusedException If there is no new advisor, or it is the advisor of the case.
   */
  public void changeAdvisor(
      final String loanRequestNumber,
      final String newAdvisor,
      final String user) {

    final var loanRequest = loanRequestOf(loanRequestNumber);
    if (!loanRequest.isOpen()) {
      throw new LoanRequestEndedException(loanRequestNumber);
    }
    final var advisor = (newAdvisor == null) ? "" : newAdvisor.strip();
    final var problems = new ArrayList<Problem>();
    if (advisor.isEmpty()) {
      problems.add(new Problem(ADVISOR, "MISSING"));
    } else if (advisor.equals(loanRequest.getAdvisor())) {
      problems.add(new Problem(ADVISOR, "SAME"));
    }
    if (!problems.isEmpty()) {
      throw new LoanRequestRefusedException(problems);
    }

    final var before = loanRequest.getAdvisor();
    loanRequest.setAdvisor(advisor);
    loanRequest.setLastActionBy(user);
    workflow.caseChanged(loanRequest);
    if (openCallOf(loanRequest).isPresent()) {
      workflow.advisorChanged(loanRequest);
    }

    log.info("'{}' handed loan request '{}' from '{}' to '{}'", user, loanRequestNumber, before, advisor);

  }

  /**
   * "Withdraw loan request": the customer withdraws, and the advisor or team lead tells the bank. The
   * reason and who withdrew are kept with the loan request, and the process is told. It ends whatever
   * the case was doing and goes on to "Record withdrawal" and "Confirm withdrawal".
   *
   * <p>
   * The loan request is locked first. A button pressed twice, or two people withdrawing at the same
   * moment, withdraw once: the second one finds the case withdrawn.
   * </p>
   *
   * @param loanRequestNumber The number of the loan request.
   * @param reason            Why the customer withdraws, free text.
   * @param user              The advisor or team lead who withdraws it.
   * @throws UnknownLoanRequestException If there is no such loan request.
   * @throws LoanRequestEndedException   If the loan is paid out, the case has ended, or it is withdrawn already.
   * @throws LoanRequestRefusedException If there is no reason, or it is too long.
   */
  public void withdraw(
      final String loanRequestNumber,
      final String reason,
      final String user) {

    final var loanRequest = loanRequests
        .lockedById(loanRequestNumber)
        .orElseThrow(() -> new UnknownLoanRequestException(loanRequestNumber));
    if (!loanRequest.isOpen() || (loanRequest.getWithdrawnAt() != null)) {
      throw new LoanRequestEndedException(loanRequestNumber);
    }
    final var why = (reason == null) ? "" : reason.strip();
    if (why.isEmpty()) {
      throw new LoanRequestRefusedException(List.of(new Problem(REASON, "MISSING")));
    }
    if (why.length() > REASON_LENGTH) {
      throw new LoanRequestRefusedException(List.of(new Problem(REASON, "TOO_LONG")));
    }

    loanRequest.setWithdrawalReason(why);
    loanRequest.setWithdrawnBy(user);
    loanRequest.setWithdrawnAt(OffsetDateTime.now(clock));
    loanRequest.setLastActionBy(user);
    // The page and the case list show it at once. "Record withdrawal" sets it again, and does the rest.
    loanRequest.setStatus(LoanRequestStatus.WITHDRAWN);
    workflow.caseChanged(loanRequest);
    workflow.withdrawalRequested(loanRequest);

    log.info("'{}' withdrew loan request '{}': {}", user, loanRequestNumber, why);

  }

  /**
   * "Register missing documents": the customer handed in new documents after the bank asked for
   * them. They are added to the loan request, the process goes back to the document check, and
   * only the new documents get a task. Documents which were accepted stay accepted.
   *
   * <p>
   * The loan request is locked first. A button pressed twice, or two people registering at the
   * same moment, change the case once: the second one finds the case no longer waiting.
   * </p>
   *
   * @param loanRequestNumber The number of the loan request.
   * @param handedIn          The new documents, one row each.
   * @param user              The advisor or clerk who registers them.
   * @throws UnknownLoanRequestException                 If there is no such loan request.
   * @throws LoanRequestNotWaitingForDocumentsException If the loan request does not wait for documents.
   * @throws LoanRequestRefusedException                 If there is no row, a row has no type or no archive
   *                                                     reference, or a reference is there already.
   */
  public void registerMissingDocuments(
      final String loanRequestNumber,
      final List<DocumentHandedIn> handedIn,
      final String user) {

    final var loanRequest = loanRequests
        .lockedById(loanRequestNumber)
        .orElseThrow(() -> new UnknownLoanRequestException(loanRequestNumber));
    if (loanRequest.getStatus() != LoanRequestStatus.WAITING_FOR_DOCUMENTS) {
      throw new LoanRequestNotWaitingForDocumentsException(loanRequestNumber);
    }
    final var problems = registeredDocumentsProblems(loanRequest, handedIn);
    if (!problems.isEmpty()) {
      throw new LoanRequestRefusedException(problems);
    }

    loanRequest.registerDocuments(handedIn);
    loanRequest.setStatus(LoanRequestStatus.CHECKING_DOCUMENTS);
    loanRequest.setLastActionBy(user);
    workflow.caseChanged(loanRequest);
    workflow.missingDocumentsReceived(loanRequest);

    log.info("'{}' registered {} document(s) for loan request '{}'", user, handedIn.size(), loanRequestNumber);

  }

  private static List<Problem> registeredDocumentsProblems(
      final Aggregate loanRequest,
      final List<DocumentHandedIn> handedIn) {

    if ((handedIn == null) || handedIn.isEmpty()) {
      return List.of(new Problem(DOCUMENTS, "MISSING"));
    }
    final var incomplete = handedIn
        .stream()
        .anyMatch(document -> (document.documentType() == null) || (document.archiveReference() == null)
            || document.archiveReference().isBlank());
    if (incomplete) {
      return List.of(new Problem(DOCUMENTS, "INCOMPLETE"));
    }
    final var known = new HashSet<String>();
    loanRequest
        .getDocuments()
        .forEach(document -> known.add(document.archiveReference()));
    final var duplicate = handedIn
        .stream()
        .anyMatch(document -> !known.add(document.archiveReference()));
    return duplicate ? List.of(new Problem(DOCUMENTS, "DUPLICATE")) : List.of();

  }

  private static Optional<Task> latestCompleted(
      final Aggregate loanRequest,
      final Class<? extends TaskData> type) {

    return loanRequest
        .getTasks()
        .values()
        .stream()
        .filter(task -> task.holds(type))
        .filter(task -> task.getCompletedBy() != null)
        .max(Comparator.comparing(Task::getCompletedAt));

  }

  private static CaseView.RiskAssessmentResult riskAssessmentOf(
      final Aggregate loanRequest) {

    return latestCompleted(loanRequest, AssessRiskTaskData.class)
        .map(task -> {
          final AssessRiskTaskData data = task.getData();
          return new CaseView.RiskAssessmentResult(task.getCompletedBy(), task.getCompletedAt(), data.recommendation(),
              data.collateral(), data.comment());
        })
        .orElse(null);

  }

  private static CaseView.ApprovalResult approvalOf(
      final Aggregate loanRequest) {

    return latestCompleted(loanRequest, ApproveLoanTaskData.class)
        .map(task -> {
          final ApproveLoanTaskData data = task.getData();
          return new CaseView.ApprovalResult(task.getCompletedBy(), task.getCompletedAt(), data.decision(), data.reason());
        })
        .orElse(null);

  }

  private static List<CaseView.PartnerAnswerRow> partnerAnswersOf(
      final Aggregate loanRequest) {

    return loanRequest
        .getPartnerAnswers()
        .values()
        .stream()
        .sorted(Comparator.comparing(PartnerBankAnswer::getAskedAt, Comparator.nullsLast(Comparator.naturalOrder())))
        .map(answer -> new CaseView.PartnerAnswerRow(
            answer.getPartnerBankId(),
            answer.getStatus(),
            answer.getAskedAt(),
            answer.getAnsweredAt(),
            answer.getShareAmount(),
            answer.getFundingMarginPercent(),
            answer.getValidUntil(),
            answer.getRefusalReason(),
            answer.getPartnerBankId().equals(loanRequest.getPartnerBankId())))
        .toList();

  }

  private static List<CaseAction> allowedActions(
      final Aggregate loanRequest,
      final Set<String> groups) {

    final var actions = new ArrayList<CaseAction>();
    if (loanRequest.isOpen() && groups.contains(Groups.TEAM_LEADS)) {
      actions.add(CaseAction.CHANGE_ADVISOR);
    }
    final var mayWithdraw = groups.contains(Groups.ADVISORS) || groups.contains(Groups.TEAM_LEADS);
    if (mayWithdraw && loanRequest.isOpen() && (loanRequest.getWithdrawnAt() == null)) {
      actions.add(CaseAction.WITHDRAW_LOAN_REQUEST);
    }
    final var mayRegister = groups.contains(Groups.ADVISORS) || groups.contains(Groups.BACK_OFFICE);
    if (mayRegister && (loanRequest.getStatus() == LoanRequestStatus.WAITING_FOR_DOCUMENTS)) {
      actions.add(CaseAction.REGISTER_MISSING_DOCUMENTS);
    }
    return actions;

  }

  private static Optional<Task> openCallOf(
      final Aggregate loanRequest) {

    return loanRequest
        .getTasks()
        .values()
        .stream()
        .filter(Task::isOpen)
        .filter(task -> task.holds(CallCustomerTaskData.class))
        .findFirst();

  }

  private Aggregate loanRequestOf(
      final String loanRequestNumber) {

    return loanRequests
        .findById(loanRequestNumber)
        .orElseThrow(() -> new UnknownLoanRequestException(loanRequestNumber));

  }

}
