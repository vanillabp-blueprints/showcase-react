package com.acme.bank.loanapproval.creditcheck;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.externalsystems.creditrating.CreditAnswer;
import com.acme.bank.externalsystems.creditrating.CreditAnswers;
import com.acme.bank.externalsystems.creditrating.CreditRating;
import com.acme.bank.externalsystems.creditrating.Inquiry;
import com.acme.bank.externalsystems.creditrating.UnknownInquiryException;
import com.acme.bank.loanapproval.LoanRequestRefusedException;
import com.acme.bank.loanapproval.LoanRequestRefusedException.Problem;
import com.acme.bank.loanapproval.config.LoanApprovalProperties;
import com.acme.bank.loanapproval.model.usertask.RateManuallyTaskData;
import com.acme.bank.loanapproval.model.usertask.Task;

import io.vanillabp.cockpit.support.usertask.BcTaskNotOpenException;
import io.vanillabp.cockpit.support.usertask.BcUnknownTaskException;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the credit check. It never touches VanillaBP: the process is reached
 * through {@link CreditCheckWorkflow}, and the BPMS reaches it through
 * {@link CreditCheckTaskHandler}. The credit agency reaches it through {@link CreditAnswers}.
 */
@Slf4j
@Service
@Transactional
public class CreditCheckService implements CreditAnswers {

  @Autowired
  private CreditRating creditRating;

  @Autowired
  private CreditCheckCounters counters;

  @Autowired
  private CreditCheckRepository creditChecks;

  @Autowired
  private CreditCheckWorkflow workflow;

  @Autowired
  private Clock clock;

  @Autowired
  private LoanApprovalProperties properties;

  private static final int MIN_SCORE = 0;

  private static final int MAX_SCORE = 1000;

  /** The kinds of case which ask for credit checks, each one with its way to take the result. */
  private final Map<Asker, AskingCase> askingCases;

  public CreditCheckService(
      final List<AskingCase> askingCases) {

    this.askingCases = askingCases
        .stream()
        .collect(Collectors.toMap(AskingCase::asker, Function.identity()));

  }

  /**
   * Another case asks for a credit check. The credit check gets its number and starts by the
   * message "Credit check requested".
   *
   * @param request Who asks, for which case, and about whom.
   * @return The number of the new credit check.
   */
  public String requested(
      final CreditCheckRequest request) {

    final var requestedAt = OffsetDateTime.now(clock);
    final var customer = request.customer();
    final var creditCheck = CreditCheck
        .builder()
        .creditCheckNumber(nextCreditCheckNumber(requestedAt.getYear()))
        .status(CreditCheckStatus.WAITING_FOR_AGENCY)
        .askedBy(request.askedBy())
        .askingCaseNumber(request.askingCaseNumber())
        .askingCaseItem(request.askingCaseItem())
        .lastActionBy(request.requestedBy())
        .requestedAt(requestedAt)
        .customerNumber(customer.customerNumber())
        .customerFirstName(customer.firstName())
        .customerLastName(customer.lastName())
        .customerDateOfBirth(customer.dateOfBirth())
        .customerStreet(customer.street())
        .customerPostalCode(customer.postalCode())
        .customerCity(customer.city())
        .customerCountry(customer.country())
        .build();

    workflow.requested(creditCheck);

    log.info("Credit check '{}' was asked for by {} '{}' about customer '{}'", creditCheck.getCreditCheckNumber(),
        request.askedBy(), request.askingCaseNumber(), customer.customerNumber());

    return creditCheck.getCreditCheckNumber();

  }

  /**
   * "Ask credit agency": the agency gets the inquiry and gives its reference. The bank's own
   * reference is the number of the credit check. A second delivery of the task asks nothing: the
   * agency knows the reference already.
   *
   * @param creditCheck The credit check.
   */
  public void askCreditAgency(
      final CreditCheck creditCheck) {

    if (creditCheck.getAgencyReference() != null) {
      log.info("The agency was asked for credit check '{}' before", creditCheck.getCreditCheckNumber());
      return;
    }

    final var askedAt = OffsetDateTime.now(clock);
    creditCheck.setAgencyAskedAt(askedAt);
    creditCheck.setAgencyDeadlineAt(askedAt.plus(properties.agencyAnswerWithin()));
    final var agencyReference = creditRating.ask(new Inquiry(
        creditCheck.getCreditCheckNumber(),
        creditCheck
            .getAskedBy()
            .purpose(),
        new Inquiry.Person(
            creditCheck.getCustomerNumber(),
            creditCheck.getCustomerFirstName(),
            creditCheck.getCustomerLastName(),
            creditCheck.getCustomerDateOfBirth(),
            creditCheck.getCustomerStreet(),
            creditCheck.getCustomerPostalCode(),
            creditCheck.getCustomerCity(),
            creditCheck.getCustomerCountry())));
    creditCheck.setAgencyReference(agencyReference);

    log.info("The agency took credit check '{}' as '{}'", creditCheck.getCreditCheckNumber(), agencyReference);

  }

  /**
   * The agency answers. The score is taken once: an answer which comes again, also with another
   * score, changes nothing. An answer which comes after the waiting time is ignored: the risk team
   * rates the customer then, and the score it enters is the one the case which asked gets. The agency finds the credit check by the number of the bank or by
   * its own reference.
   *
   * @param answer What the agency reported.
   * @throws UnknownInquiryException If neither reference belongs to a credit check.
   */
  @Override
  public void take(
      final CreditAnswer answer) throws UnknownInquiryException {

    final var creditCheck = creditChecks
        .lockedById(answer.reference())
        .or(() -> creditChecks.lockedByAgencyReference(answer.agencyReference()))
        .orElseThrow(() -> new UnknownInquiryException(answer));

    if (creditCheck.getStatus() != CreditCheckStatus.WAITING_FOR_AGENCY) {
      log.info("Credit check '{}' does not wait for the agency any more, so the late answer '{}' is ignored",
          creditCheck.getCreditCheckNumber(), answer.agencyReference());
      return;
    }
    if (creditCheck.getScore() != null) {
      log.info("The score of credit check '{}' came before, so the answer '{}' changes nothing",
          creditCheck.getCreditCheckNumber(), answer.agencyReference());
      return;
    }

    creditCheck.setScore(answer.score());
    creditCheck.setScoreSource(ScoreSource.AGENCY);
    creditCheck.setReportedAt(answer.reportedAt());
    workflow.agencyAnswered(creditCheck);

    log.info("The agency reported the score {} for credit check '{}'", answer.score(),
        creditCheck.getCreditCheckNumber());

  }

  /**
   * The agency did not answer in time, and the process opened the user task "Rate customer
   * manually". It becomes a row of its own next to the credit check, and the status says that the
   * risk team is rating.
   *
   * @param creditCheck The credit check.
   * @param taskId      The id of the user task just created.
   */
  public void rateManuallyOpened(
      final CreditCheck creditCheck,
      final String taskId) {

    creditCheck.addTask(Task.opened(taskId, RateManuallyTaskData.empty()));
    creditCheck.setStatus(CreditCheckStatus.MANUAL_RATING);
    workflow.caseChanged(creditCheck);

    log.info("The agency did not answer credit check '{}' in time, so the risk team rates customer '{}'",
        creditCheck.getCreditCheckNumber(), creditCheck.getCustomerNumber());

  }

  /**
   * The process took a user task away before somebody completed it.
   *
   * @param creditCheck The credit check.
   * @param taskId      The id of the user task which was canceled.
   */
  public void taskCanceled(
      final CreditCheck creditCheck,
      final String taskId) {

    creditCheck
        .getTask(taskId)
        .ifPresent(Task::cancel);

  }

  /**
   * The id of the open user task "Rate customer manually" of a credit check.
   *
   * @param creditCheckNumber The number of the credit check.
   * @return The id of the task.
   * @throws BcUnknownTaskException If the credit check has no open rating.
   */
  @Transactional(readOnly = true)
  public String openRateManuallyTask(
      final String creditCheckNumber) {

    return creditChecks
        .findById(creditCheckNumber)
        .flatMap(creditCheck -> creditCheck
            .getTasks()
            .values()
            .stream()
            .filter(Task::isOpen)
            .filter(task -> task.holds(RateManuallyTaskData.class))
            .map(Task::getTaskId)
            .findFirst())
        .orElseThrow(() -> new BcUnknownTaskException(creditCheckNumber, "rateCustomerManually"));

  }

  /**
   * What the form of "Rate customer manually" shows.
   *
   * @param creditCheckNumber The number of the credit check.
   * @param taskId            The id of the user task.
   * @param member            Whether the user may work on the task. Somebody else who worked on it reads it only.
   * @return The case data to read and the draft, or what was sent if the task is done.
   * @throws BcUnknownTaskException If the credit check has no such task.
   */
  @Transactional(readOnly = true)
  public RateManuallyView rateManuallyForm(
      final String creditCheckNumber,
      final String taskId,
      final boolean member) {

    final var creditCheck = creditCheckOf(creditCheckNumber, taskId);
    final var task = rateTaskOf(creditCheck, taskId);
    final RateManuallyTaskData draft = task.getData();
    return new RateManuallyView(
        creditCheck.getCreditCheckNumber(),
        creditCheck.customerName(),
        creditCheck.getAskedBy(),
        creditCheck.getAskingCaseNumber(),
        creditCheck.getAgencyAskedAt(),
        draft.score(),
        draft.source(),
        !member || !task.isOpen());

  }

  /**
   * Keeps the form of "Rate customer manually" with the task. It changes the task only: the credit
   * check and the process know nothing about a draft.
   *
   * @param creditCheckNumber The number of the credit check.
   * @param taskId            The id of the user task.
   * @param entry             What the analyst entered so far.
   * @param user              The user who saves.
   */
  public void saveRateManuallyDraft(
      final String creditCheckNumber,
      final String taskId,
      final RateManuallyEntry entry,
      final String user) {

    final var creditCheck = creditCheckOf(creditCheckNumber, taskId);
    final var task = openRateTask(creditCheck, taskId);
    task.saveDraft(new RateManuallyTaskData(entry.score(), entry.source()));
    if (task.recordWork(user)) {
      workflow.taskChanged(creditCheck, taskId);
    }

  }

  /**
   * The analyst found the score another way. The task is completed, the score and its source
   * are written to the credit check, and the process goes on to report the score to the case which
   * asked. The credit check is locked, so an agency answer at the same moment sees what happened.
   *
   * @param creditCheckNumber The number of the credit check.
   * @param taskId            The id of the user task.
   * @param entry             What the analyst entered.
   * @param user              The analyst who completes the task.
   * @throws LoanRequestRefusedException If the score is missing or not from 0 to 1000, or the source
   *                                     is missing. The task stays open.
   */
  public void completeRateManually(
      final String creditCheckNumber,
      final String taskId,
      final RateManuallyEntry entry,
      final String user) {

    final var creditCheck = creditChecks
        .lockedById(creditCheckNumber)
        .orElseThrow(() -> new BcUnknownTaskException(creditCheckNumber, taskId));
    final var task = openRateTask(creditCheckOf(creditCheck, taskId), taskId);
    final var problems = new ArrayList<Problem>();
    if (entry.score() == null) {
      problems.add(new Problem("score", "MISSING"));
    } else if ((entry.score() < MIN_SCORE) || (entry.score() > MAX_SCORE)) {
      problems.add(new Problem("score", "OUT_OF_RANGE"));
    }
    final var source = (entry.source() == null) ? "" : entry.source().strip();
    if (source.isEmpty()) {
      problems.add(new Problem("source", "MISSING"));
    }
    if (!problems.isEmpty()) {
      throw new LoanRequestRefusedException(problems);
    }

    task.complete(new RateManuallyTaskData(entry.score(), source), user);
    creditCheck.setScore(entry.score());
    creditCheck.setScoreSource(ScoreSource.MANUAL);
    creditCheck.setManualSource(source);
    creditCheck.setRatedBy(user);
    creditCheck.setLastActionBy(user);
    workflow.completeUserTask(creditCheck, taskId);

    log.info("'{}' rated the customer of credit check '{}' with the score {}", user, creditCheckNumber, entry.score());

  }

  /**
   * The credit check as the case page shows it.
   *
   * @param creditCheckNumber The number of the credit check.
   * @return What the page shows.
   * @throws UnknownCreditCheckException If there is no such credit check.
   */
  @Transactional(readOnly = true)
  public CreditCheckView caseOf(
      final String creditCheckNumber) {

    final var creditCheck = creditChecks
        .findById(creditCheckNumber)
        .orElseThrow(() -> new UnknownCreditCheckException(creditCheckNumber));
    return new CreditCheckView(
        creditCheck.getCreditCheckNumber(),
        creditCheck.customerName(),
        creditCheck.getCustomerNumber(),
        creditCheck.getAskedBy(),
        creditCheck.getAskingCaseNumber(),
        creditCheck.getStatus(),
        creditCheck.getAgencyReference(),
        creditCheck.getScore(),
        creditCheck.getScoreSource(),
        creditCheck.getRatedBy());

  }

  /**
   * "Report result": the score goes to the case which asked, once. The case may not wait for it
   * any more. It decides what that means, the credit check finishes either way.
   *
   * @param creditCheck The credit check.
   */
  public void reportResult(
      final CreditCheck creditCheck) {

    if (creditCheck.getResultReportedAt() != null) {
      return;
    }

    askingCases
        .get(creditCheck.getAskedBy())
        .creditCheckFinished(new FinishedCreditCheck(creditCheck.getAskingCaseNumber(), creditCheck.getAskingCaseItem(),
            creditCheck.getCreditCheckNumber(), creditCheck.getCustomerNumber(), creditCheck.getScore()));
    creditCheck.setResultReportedAt(OffsetDateTime.now(clock));

  }

  /**
   * The process ended. Whatever the notification brings, it arrives at least once, so this sets
   * the final status and the time and nothing else.
   *
   * @param creditCheck The credit check which ended.
   */
  public void ended(
      final CreditCheck creditCheck) {

    creditCheck.setStatus(CreditCheckStatus.FINISHED);
    if (creditCheck.getFinishedAt() == null) {
      creditCheck.setFinishedAt(OffsetDateTime.now(clock));
    }

  }

  /**
   * The next number of a credit check, for example {@code CC-2026-004711}. The counter of the
   * year is locked until the end of the transaction, so two requests never get the same number.
   */
  private String nextCreditCheckNumber(
      final int year) {

    final var counter = counters
        .lockedFor(year)
        .orElseGet(() -> new CreditCheckCounter(year, 0));
    counter.setTaken(counter.getTaken() + 1);
    counters.saveAndFlush(counter);
    return String.format("CC-%d-%06d", year, counter.getTaken());

  }

  private CreditCheck creditCheckOf(
      final String creditCheckNumber,
      final String taskId) {

    return creditChecks
        .findById(creditCheckNumber)
        .map(found -> creditCheckOf(found, taskId))
        .orElseThrow(() -> new BcUnknownTaskException(creditCheckNumber, taskId));

  }

  private static CreditCheck creditCheckOf(
      final CreditCheck creditCheck,
      final String taskId) {

    if (!creditCheck.getTasks().containsKey(taskId)) {
      throw new BcUnknownTaskException(creditCheck.getCreditCheckNumber(), taskId);
    }
    return creditCheck;

  }

  private static Task rateTaskOf(
      final CreditCheck creditCheck,
      final String taskId) {

    final var task = creditCheck
        .getTask(taskId)
        .orElseThrow(() -> new BcUnknownTaskException(creditCheck.getCreditCheckNumber(), taskId));
    if (!task.holds(RateManuallyTaskData.class)) {
      throw new BcUnknownTaskException(creditCheck.getCreditCheckNumber(), taskId);
    }
    return task;

  }

  private static Task openRateTask(
      final CreditCheck creditCheck,
      final String taskId) {

    final var task = rateTaskOf(creditCheck, taskId);
    if (!task.isOpen()) {
      throw new BcTaskNotOpenException(creditCheck.getCreditCheckNumber(), taskId);
    }
    return task;

  }

}
