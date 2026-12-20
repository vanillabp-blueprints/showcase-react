package com.acme.bank.loanapproval;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.externalsystems.correspondence.Correspondence;
import com.acme.bank.externalsystems.correspondence.Letter;
import com.acme.bank.externalsystems.correspondence.Recipient;
import com.acme.bank.externalsystems.correspondence.Template;
import com.acme.bank.loanapproval.LoanRequestRefusedException.Problem;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.RiskClass;
import com.acme.bank.loanapproval.model.usertask.AssessRiskTaskData;
import com.acme.bank.loanapproval.model.usertask.Task;

import io.vanillabp.cockpit.support.usertask.BcTaskNotOpenException;
import io.vanillabp.cockpit.support.usertask.BcUnknownTaskException;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the risk assessment: the risk team gets one mail when the task opens, the
 * analyst assesses the risk of a loan of the class medium or high, and the process goes on. It
 * never touches VanillaBP: the process is reached through {@link Workflow}, and the BPMS reaches
 * it through {@link WorkflowTaskHandler}.
 */
@Slf4j
@Service
@Transactional
public class RiskAssessmentService {

  /** The mailbox of the risk team. The risk team works from it, so the cockpit sends no notification. */
  static final String RISK_TEAM_MAILBOX = "RISK_TEAM";

  /** The mailbox of the head of lending. */
  static final String HEAD_OF_LENDING_MAILBOX = "HEAD_OF_LENDING";

  /** The longest text of the collateral. */
  static final int LONGEST_COLLATERAL = 500;

  /** The longest text of the comment. */
  static final int LONGEST_COMMENT = 1000;

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private Workflow workflow;

  @Autowired
  private Correspondence correspondence;

  /**
   * The process opened the user task "Assess risk". It becomes a row of its own next to the loan
   * request, the status says that the risk is being assessed, and the risk team gets one mail.
   * The reference of the mail has no task in it: a loan request is assessed once, so a task which
   * the BPMS delivers twice sends one mail.
   *
   * @param loanRequest The loan request.
   * @param taskId      The id of the user task just created.
   */
  public void assessRiskOpened(
      final Aggregate loanRequest,
      final String taskId) {

    loanRequest.addTask(Task.opened(taskId, AssessRiskTaskData.empty()));
    loanRequest.setStatus(LoanRequestStatus.RISK_ASSESSMENT);
    workflow.caseChanged(loanRequest);

    final var number = loanRequest.getLoanRequestNumber();
    final var letterId = correspondence.send(new Letter(
        number + "-RISK_TEAM_NEW_ASSESSMENT",
        Template.RISK_TEAM_NEW_ASSESSMENT,
        Recipient.internalMailbox(RISK_TEAM_MAILBOX),
        "en",
        Map.of(
            "loanRequestNumber", number,
            "customer", loanRequest.customerName(),
            "amount", loanRequest.getAmount().toPlainString() + " EUR",
            "riskClass", loanRequest.getRiskClass().name()),
        List.of()));

    log.info("Loan request '{}' waits for the risk team, which got the mail '{}'", number, letterId);

  }

  /**
   * The process escalated a very large loan: the head of lending must know while the risk is
   * being assessed. The mailbox of the head of lending gets one mail. The reference of the mail
   * has no task in it: a loan request is escalated once, so a task which the BPMS delivers twice
   * sends one mail. The case itself does not change.
   *
   * @param loanRequest The loan request.
   */
  public void informHeadOfLending(
      final Aggregate loanRequest) {

    final var number = loanRequest.getLoanRequestNumber();
    final var letterId = correspondence.send(new Letter(
        number + "-HEAD_OF_LENDING_VERY_LARGE_LOAN",
        Template.HEAD_OF_LENDING_VERY_LARGE_LOAN,
        Recipient.internalMailbox(HEAD_OF_LENDING_MAILBOX),
        "en",
        Map.of(
            "loanRequestNumber", number,
            "customer", loanRequest.customerName(),
            "amount", loanRequest.getAmount().toPlainString() + " EUR",
            "riskClass", loanRequest.getRiskClass().name()),
        List.of()));

    log.info("The head of lending was told about the very large loan request '{}' by the mail '{}'", number, letterId);

  }

  /**
   * The id of the open user task "Assess risk" of a loan request.
   *
   * @param loanRequestNumber The number of the loan request.
   * @return The id of the task.
   * @throws BcUnknownTaskException If the loan request has no open assessment.
   */
  @Transactional(readOnly = true)
  public String openAssessRiskTask(
      final String loanRequestNumber) {

    return loanRequests
        .findById(loanRequestNumber)
        .flatMap(loanRequest -> loanRequest
            .getTasks()
            .values()
            .stream()
            .filter(Task::isOpen)
            .filter(task -> task.holds(AssessRiskTaskData.class))
            .map(Task::getTaskId)
            .findFirst())
        .orElseThrow(() -> new BcUnknownTaskException(loanRequestNumber, "assessRisk"));

  }

  /**
   * What the form of "Assess risk" shows.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param taskId            The id of the user task.
   * @param member            Whether the user may work on the task. Somebody else who worked on it reads it only.
   * @return The case data to read and the draft, or what was sent if the task is done.
   * @throws BcUnknownTaskException If the loan request has no such task.
   */
  @Transactional(readOnly = true)
  public AssessRiskView assessRiskForm(
      final String loanRequestNumber,
      final String taskId,
      final boolean member) {

    final var loanRequest = loanRequestOf(loanRequestNumber, taskId);
    final var task = assessTaskOf(loanRequest, taskId);
    final AssessRiskTaskData draft = task.getData();
    return new AssessRiskView(
        loanRequest.getLoanRequestNumber(),
        loanRequest.customerName(),
        loanRequest.getAmount(),
        loanRequest.getTermMonths(),
        loanRequest.getPurpose(),
        loanRequest.getScore(),
        loanRequest.getRiskClass(),
        loanRequest.getDocuments(),
        draft.recommendation(),
        draft.collateral(),
        draft.comment(),
        !member || !task.isOpen());

  }

  /**
   * Keeps the form of "Assess risk" with the task. It changes the task only: the loan request and
   * the process know nothing about a draft.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param taskId            The id of the user task.
   * @param entry             What the analyst entered so far.
   * @param user              The user who saves.
   */
  public void saveAssessRiskDraft(
      final String loanRequestNumber,
      final String taskId,
      final AssessRiskEntry entry,
      final String user) {

    final var loanRequest = loanRequestOf(loanRequestNumber, taskId);
    final var task = openAssessTask(loanRequest, taskId);
    task.saveDraft(new AssessRiskTaskData(entry.recommendation(), entry.collateral(), entry.comment()));
    if (task.recordWork(user)) {
      workflow.taskChanged(loanRequest, taskId);
    }

  }

  /**
   * The analyst assessed the risk. The recommendation and the comment are required, and so is the
   * collateral for the risk class HIGH. The task is completed and the process goes on.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param taskId            The id of the user task.
   * @param entry             What the analyst entered.
   * @param user              The analyst who completes the task.
   * @throws LoanRequestRefusedException If an entry is missing or too long. The task stays open.
   */
  public void completeAssessRisk(
      final String loanRequestNumber,
      final String taskId,
      final AssessRiskEntry entry,
      final String user) {

    final var loanRequest = loanRequestOf(loanRequestNumber, taskId);
    final var task = openAssessTask(loanRequest, taskId);
    final var problems = problemsOf(entry, loanRequest.getRiskClass());
    if (!problems.isEmpty()) {
      throw new LoanRequestRefusedException(problems);
    }

    task.complete(new AssessRiskTaskData(entry.recommendation(), blankToNull(entry.collateral()), entry.comment().strip()), user);
    loanRequest.setLastActionBy(user);
    workflow.completeUserTask(loanRequest, taskId);

    log.info("'{}' assessed the risk of loan request '{}' and recommends {}", user, loanRequestNumber,
        entry.recommendation());

  }

  private static List<Problem> problemsOf(
      final AssessRiskEntry entry,
      final RiskClass riskClass) {

    final var problems = new ArrayList<Problem>();
    if (entry.recommendation() == null) {
      problems.add(new Problem("recommendation", "MISSING"));
    }
    final var collateralIsNeeded = riskClass == RiskClass.HIGH;
    if (collateralIsNeeded && isBlank(entry.collateral())) {
      problems.add(new Problem("collateral", "MISSING"));
    } else if ((entry.collateral() != null) && (entry.collateral().length() > LONGEST_COLLATERAL)) {
      problems.add(new Problem("collateral", "TOO_LONG"));
    }
    if (isBlank(entry.comment())) {
      problems.add(new Problem("comment", "MISSING"));
    } else if (entry.comment().length() > LONGEST_COMMENT) {
      problems.add(new Problem("comment", "TOO_LONG"));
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

  private static Task assessTaskOf(
      final Aggregate loanRequest,
      final String taskId) {

    final var task = loanRequest
        .getTask(taskId)
        .orElseThrow(() -> new BcUnknownTaskException(loanRequest.getLoanRequestNumber(), taskId));
    if (!task.holds(AssessRiskTaskData.class)) {
      throw new BcUnknownTaskException(loanRequest.getLoanRequestNumber(), taskId);
    }
    return task;

  }

  private static Task openAssessTask(
      final Aggregate loanRequest,
      final String taskId) {

    final var task = assessTaskOf(loanRequest, taskId);
    if (!task.isOpen()) {
      throw new BcTaskNotOpenException(loanRequest.getLoanRequestNumber(), taskId);
    }
    return task;

  }

}
