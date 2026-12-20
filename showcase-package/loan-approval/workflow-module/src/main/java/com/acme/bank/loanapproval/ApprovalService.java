package com.acme.bank.loanapproval;

import java.util.ArrayList;
import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.loanapproval.LoanRequestRefusedException.Problem;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.ApprovalDecision;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.usertask.AssessRiskTaskData;
import com.acme.bank.loanapproval.model.usertask.ApproveLoanTaskData;
import com.acme.bank.loanapproval.model.usertask.Task;

import io.vanillabp.cockpit.support.usertask.BcTaskNotOpenException;
import io.vanillabp.cockpit.support.usertask.BcUnknownTaskException;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the approval: an approver decides about a loan after its risk was assessed,
 * with four eyes. Neither the analyst of this loan nor the requester decides. The module enforces
 * this itself: the cockpit is told not to offer the task to them, and the module refuses them
 * anyway, because anybody can call an endpoint with a link. It never touches VanillaBP: the process
 * is reached through {@link Workflow}, and the BPMS reaches it through {@link WorkflowTaskHandler}.
 */
@Slf4j
@Service
@Transactional
public class ApprovalService {

  /** The longest text of the reason. */
  static final int LONGEST_REASON = 1000;

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private Workflow workflow;

  /**
   * The process opened the user task "Approve loan". It becomes a row of its own next to the loan
   * request, and the status says that the loan waits for approval.
   *
   * @param loanRequest The loan request.
   * @param taskId      The id of the user task just created.
   */
  public void approveLoanOpened(
      final Aggregate loanRequest,
      final String taskId) {

    loanRequest.addTask(Task.opened(taskId, ApproveLoanTaskData.empty()));
    loanRequest.setStatus(LoanRequestStatus.WAITING_FOR_APPROVAL);
    workflow.caseChanged(loanRequest);

    log.info("Loan request '{}' waits for an approver", loanRequest.getLoanRequestNumber());

  }

  /**
   * The users the cockpit must not offer "Approve loan" to: the analyst of this loan and the
   * requester. Call it inside a transaction.
   *
   * @param loanRequest The loan request.
   * @return The user names, each once.
   */
  public List<String> excludedFromApproving(
      final Aggregate loanRequest) {

    return FourEyesRules.excluded(analystOf(loanRequest), loanRequest.getRequestedBy());

  }

  /**
   * The id of the open user task "Approve loan" of a loan request.
   *
   * @param loanRequestNumber The number of the loan request.
   * @return The id of the task.
   * @throws BcUnknownTaskException If the loan request has no open approval.
   */
  @Transactional(readOnly = true)
  public String openApproveLoanTask(
      final String loanRequestNumber) {

    return loanRequests
        .findById(loanRequestNumber)
        .flatMap(loanRequest -> loanRequest
            .getTasks()
            .values()
            .stream()
            .filter(Task::isOpen)
            .filter(task -> task.holds(ApproveLoanTaskData.class))
            .map(Task::getTaskId)
            .findFirst())
        .orElseThrow(() -> new BcUnknownTaskException(loanRequestNumber, "approveLoan"));

  }

  /**
   * What the form of "Approve loan" shows. A user who must not decide gets the form read only.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param taskId            The id of the user task.
   * @param user              The user who opens the form.
   * @param member            Whether the user may work on the task. Somebody else who worked on it reads it only.
   * @return The case data, the risk assessment and the draft, or what was sent if the task is done.
   * @throws BcUnknownTaskException If the loan request has no such task.
   */
  @Transactional(readOnly = true)
  public ApproveLoanView approveLoanForm(
      final String loanRequestNumber,
      final String taskId,
      final String user,
      final boolean member) {

    final var loanRequest = loanRequestOf(loanRequestNumber, taskId);
    final var task = approveTaskOf(loanRequest, taskId);
    final ApproveLoanTaskData draft = task.getData();
    final var assessment = loanRequest.completedAssessment();
    final AssessRiskTaskData assessed = assessment
        .<AssessRiskTaskData>map(Task::getData)
        .orElse(AssessRiskTaskData.empty());
    return new ApproveLoanView(
        loanRequest.getLoanRequestNumber(),
        loanRequest.customerName(),
        loanRequest.getAmount(),
        loanRequest.getTermMonths(),
        loanRequest.getPurpose(),
        loanRequest.getScore(),
        loanRequest.getRiskClass(),
        loanRequest.getDocuments(),
        assessed.recommendation(),
        assessed.collateral(),
        assessed.comment(),
        assessment
            .map(Task::getCompletedBy)
            .orElse(null),
        !member || !task.isOpen() || !mayDecide(loanRequest, user),
        draft.decision(),
        draft.reason());

  }

  /**
   * Keeps the form of "Approve loan" with the task. It changes the task only: the loan request and
   * the process know nothing about a draft.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param taskId            The id of the user task.
   * @param entry             What the approver entered so far.
   * @param user              The user who saves.
   * @throws FourEyesViolationException If the user assessed the risk of this loan or requested it.
   */
  public void saveApproveLoanDraft(
      final String loanRequestNumber,
      final String taskId,
      final ApproveLoanEntry entry,
      final String user) {

    final var loanRequest = loanRequestOf(loanRequestNumber, taskId);
    final var task = openApproveTask(loanRequest, taskId);
    requireMayDecide(loanRequest, user);
    task.saveDraft(new ApproveLoanTaskData(entry.decision(), entry.reason()));
    if (task.recordWork(user)) {
      workflow.taskChanged(loanRequest, taskId);
    }

  }

  /**
   * The approver decided. The decision is required, and so is the reason for a rejection. The task
   * is completed and the process goes on: to the next step after an approval, to the letter of
   * rejection after a rejection.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param taskId            The id of the user task.
   * @param entry             What the approver entered.
   * @param user              The approver who completes the task.
   * @throws FourEyesViolationException  If the user assessed the risk of this loan or requested it.
   * @throws LoanRequestRefusedException If an entry is missing or too long. The task stays open.
   */
  public void completeApproveLoan(
      final String loanRequestNumber,
      final String taskId,
      final ApproveLoanEntry entry,
      final String user) {

    final var loanRequest = loanRequestOf(loanRequestNumber, taskId);
    final var task = openApproveTask(loanRequest, taskId);
    requireMayDecide(loanRequest, user);
    final var problems = problemsOf(entry);
    if (!problems.isEmpty()) {
      throw new LoanRequestRefusedException(problems);
    }

    task.complete(new ApproveLoanTaskData(entry.decision(), blankToNull(entry.reason())), user);
    loanRequest.takeApproval(entry.decision() == ApprovalDecision.APPROVE);
    loanRequest.setLastActionBy(user);
    workflow.completeUserTask(loanRequest, taskId);

    log.info("'{}' decided about loan request '{}': {}", user, loanRequestNumber, entry.decision());

  }

  private static List<Problem> problemsOf(
      final ApproveLoanEntry entry) {

    final var problems = new ArrayList<Problem>();
    if (entry.decision() == null) {
      problems.add(new Problem("decision", "MISSING"));
    }
    if ((entry.decision() == ApprovalDecision.REJECT) && isBlank(entry.reason())) {
      problems.add(new Problem("reason", "MISSING"));
    } else if ((entry.reason() != null) && (entry.reason().length() > LONGEST_REASON)) {
      problems.add(new Problem("reason", "TOO_LONG"));
    }
    return problems;

  }

  private static boolean isBlank(
      final String text) {

    return (text == null) || text.isBlank();

  }

  private static String blankToNull(
      final String text) {

    return isBlank(text) ? null : text.strip();

  }

  private static String analystOf(
      final Aggregate loanRequest) {

    return loanRequest
        .completedAssessment()
        .map(Task::getCompletedBy)
        .orElse(null);

  }

  private static boolean mayDecide(
      final Aggregate loanRequest,
      final String user) {

    return FourEyesRules.mayApprove(user, analystOf(loanRequest), loanRequest.getRequestedBy());

  }

  private static void requireMayDecide(
      final Aggregate loanRequest,
      final String user) {

    if (!mayDecide(loanRequest, user)) {
      throw new FourEyesViolationException(loanRequest.getLoanRequestNumber(), user);
    }

  }

  private Aggregate loanRequestOf(
      final String loanRequestNumber,
      final String taskId) {

    return loanRequests
        .findById(loanRequestNumber)
        .filter(found -> found
            .getTasks()
            .containsKey(taskId))
        .orElseThrow(() -> new BcUnknownTaskException(loanRequestNumber, taskId));

  }

  private static Task approveTaskOf(
      final Aggregate loanRequest,
      final String taskId) {

    final var task = loanRequest
        .getTask(taskId)
        .orElseThrow(() -> new BcUnknownTaskException(loanRequest.getLoanRequestNumber(), taskId));
    if (!task.holds(ApproveLoanTaskData.class)) {
      throw new BcUnknownTaskException(loanRequest.getLoanRequestNumber(), taskId);
    }
    return task;

  }

  private static Task openApproveTask(
      final Aggregate loanRequest,
      final String taskId) {

    final var task = approveTaskOf(loanRequest, taskId);
    if (!task.isOpen()) {
      throw new BcTaskNotOpenException(loanRequest.getLoanRequestNumber(), taskId);
    }
    return task;

  }

}
