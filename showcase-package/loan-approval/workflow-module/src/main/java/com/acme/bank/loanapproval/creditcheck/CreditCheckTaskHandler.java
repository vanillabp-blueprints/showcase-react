package com.acme.bank.loanapproval.creditcheck;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.acme.bank.loanapproval.CaseSearchText;
import com.acme.bank.loanapproval.Groups;
import com.acme.bank.loanapproval.config.LoanApprovalProperties;
import com.acme.bank.loanapproval.model.usertask.Task;

import io.vanillabp.spi.cockpit.usertask.NotificationDelivery;
import io.vanillabp.spi.cockpit.usertask.PrefilledUserTaskDetails;
import io.vanillabp.spi.cockpit.usertask.UserTaskDetails;
import io.vanillabp.spi.cockpit.usertask.UserTaskDetailsProvider;
import io.vanillabp.spi.cockpit.workflow.PrefilledWorkflowDetails;
import io.vanillabp.spi.cockpit.workflow.WorkflowDetails;
import io.vanillabp.spi.cockpit.workflow.WorkflowDetailsProvider;
import io.vanillabp.spi.service.BpmnProcess;
import io.vanillabp.spi.service.TaskEvent;
import io.vanillabp.spi.service.TaskId;
import io.vanillabp.spi.service.WorkflowEnded;
import io.vanillabp.spi.service.WorkflowService;
import io.vanillabp.spi.service.WorkflowTask;

/**
 * Incoming half of the contact of the credit check with the BPMS: the process tells the
 * application what to do, and the cockpit adapter asks what the Business Cockpit shows about the
 * case.
 *
 * <p>
 * There is no {@code @Transactional} here. VanillaBP loads the aggregate, runs the method and
 * saves the aggregate in one transaction it owns.
 * </p>
 *
 * @see <a href="https://github.com/vanillabp/spi-for-java/wiki/Wiring-a-task">Wire up a task</a>
 */
@Component
@WorkflowService(
    workflowAggregateClass = CreditCheck.class,
    bpmnProcess = @BpmnProcess(bpmnProcessId = "credit_check"))
public class CreditCheckTaskHandler {

  /** The groups whose members see a credit check in the case list. */
  private static final List<String> GROUPS_WHO_SEE_A_CREDIT_CHECK = List.of(Groups.RISK_TEAM, Groups.RISK_MANAGERS);

  /** The key of the customer's name in the details of a case. A column of the case list reads it. */
  public static final String CUSTOMER = "customer";

  /** The key of the case which asked in the details of a case. */
  public static final String ASKED_FOR = "askedFor";

  /** The key of the status in the details of a case. */
  public static final String STATUS = "status";

  /** The key of the score in the details of a case. */
  public static final String SCORE = "score";

  /** The key of the kind of case which asked, in the details of a user task. A column of the task list reads it. */
  public static final String ASKED_FOR_KIND = "askedFor";

  @Autowired
  private CreditCheckService creditChecks;

  @Autowired
  private LoanApprovalProperties properties;

  @Autowired
  private Clock clock;

  /**
   * The process reached "Ask credit agency".
   *
   * @param creditCheck The credit check.
   */
  @WorkflowTask
  public void askCreditAgency(
      final CreditCheck creditCheck) {

    creditChecks.askCreditAgency(creditCheck);

  }

  /**
   * The process reached "Report result".
   *
   * @param creditCheck The credit check.
   */
  @WorkflowTask
  public void reportResult(
      final CreditCheck creditCheck) {

    creditChecks.reportResult(creditCheck);

  }

  /**
   * The BPMS opens the user task "Rate customer manually", and may take it away again. The business
   * code adds a row for the task on {@code CREATED} and marks it on {@code CANCELED}. Returning
   * does not complete the task: the form does, through the API of the module.
   *
   * @param creditCheck The credit check.
   * @param taskId      The id the BPMS gave the user task.
   * @param event       Whether the task was created or canceled.
   */
  @WorkflowTask
  public void rateCustomerManually(
      final CreditCheck creditCheck,
      @TaskId final String taskId,
      @TaskEvent final TaskEvent.Event event) {

    switch (event) {
      case CREATED -> creditChecks.rateManuallyOpened(creditCheck, taskId);
      case CANCELED -> creditChecks.taskCanceled(creditCheck, taskId);
      default -> throw new IllegalStateException("The user task 'Rate customer manually' of credit check '"
          + creditCheck.getCreditCheckNumber()
          + "' got the event "
          + event);
    }

  }

  /**
   * What the cockpit shows about the user task "Rate customer manually". The task belongs to the
   * risk team, so the candidate group is {@code RISK_TEAM} and nobody is assigned: the first
   * analyst who claims it works on it. It is due one day after it opened, and the cockpit always
   * notifies, users cannot turn it off.
   *
   * @param creditCheck The credit check.
   * @param details     What the BPMS reported, to be completed here.
   * @return The details to report.
   */
  @UserTaskDetailsProvider(taskDefinition = "rateCustomerManually")
  public UserTaskDetails rateCustomerManuallyDetails(
      final CreditCheck creditCheck,
      final PrefilledUserTaskDetails details) {

    details.setInitiator(creditCheck.getLastActionBy());
    details.setCandidateGroups(List.of(Groups.RISK_TEAM));
    details.setDueDate(OffsetDateTime
        .now(clock)
        .plus(properties.rateManuallyWithin()));
    details.setNotificationDelivery(NotificationDelivery.FORCE);
    details.setTitle(CreditCheckTitle.rateManually(creditCheck));
    details.setDetailsFulltextSearch(searchTextOf(creditCheck));
    details.setAdmittedUsers(creditCheck
        .getTask(details.getId())
        .map(Task::workedOnUsers)
        .orElse(List.of()));
    details.setDetails(Map.of(
        CUSTOMER, creditCheck.customerName(),
        ASKED_FOR_KIND, Map.of(
            "en", capitalized(creditCheck.getAskedBy().english()),
            "de", creditCheck.getAskedBy().german())));

    return details;

  }

  /** A credit check holds no phone number, so the text has none. */
  private static String searchTextOf(
      final CreditCheck creditCheck) {

    return CaseSearchText.withoutPhone(
        creditCheck.customerName(),
        creditCheck.getCustomerNumber(),
        creditCheck.getCreditCheckNumber(),
        creditCheck.getAskingCaseNumber());

  }

  private static String capitalized(
      final String text) {

    return Character.toUpperCase(text.charAt(0)) + text.substring(1);

  }

  /**
   * The process ended. The notification has nothing in front of it in the model: the end of the
   * case is not work, so no task is there only to learn about it.
   *
   * @param creditCheck The credit check.
   */
  @WorkflowEnded
  public void ended(
      final CreditCheck creditCheck) {

    creditChecks.ended(creditCheck);

  }

  /**
   * Says what the Business Cockpit shows about a credit check. The cockpit adapter calls it for
   * every report: when the case starts, changes and ends. The method only reads the aggregate.
   *
   * @param creditCheck The credit check.
   * @param details     What the cockpit adapter already knows about the case.
   * @return The details to report.
   */
  @WorkflowDetailsProvider
  public WorkflowDetails workflowDetails(
      final CreditCheck creditCheck,
      final PrefilledWorkflowDetails details) {

    details.setInitiator(creditCheck.getLastActionBy());
    details.setTitle(CreditCheckTitle.of(creditCheck));
    details.setAccessibleToGroups(GROUPS_WHO_SEE_A_CREDIT_CHECK);
    details.setDetailsFulltextSearch(searchTextOf(creditCheck));

    final var columns = new HashMap<String, Object>();
    columns.put(CUSTOMER, creditCheck.customerName());
    columns.put(ASKED_FOR, creditCheck.getAskingCaseNumber());
    columns.put(STATUS, Map.of(
        "en", creditCheck.getStatus().english(),
        "de", creditCheck.getStatus().german()));
    if (creditCheck.getScore() != null) {
      columns.put(SCORE, creditCheck.getScore());
    }
    details.setDetails(columns);

    return details;

  }

}
