package com.acme.bank.loanmaintenance;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.acme.bank.loanmaintenance.config.LoanMaintenanceProperties;
import com.acme.bank.loanmaintenance.model.Aggregate;
import com.acme.bank.loanmaintenance.model.ReviewedLoans;
import com.acme.bank.loanmaintenance.model.ReviewedLoan;

import io.vanillabp.spi.cockpit.usertask.NotificationDelivery;
import io.vanillabp.spi.cockpit.usertask.PrefilledUserTaskDetails;
import io.vanillabp.spi.cockpit.usertask.UserTaskDetails;
import io.vanillabp.spi.cockpit.usertask.UserTaskDetailsProvider;
import io.vanillabp.spi.cockpit.workflow.PrefilledWorkflowDetails;
import io.vanillabp.spi.cockpit.workflow.WorkflowDetails;
import io.vanillabp.spi.cockpit.workflow.WorkflowDetailsProvider;
import io.vanillabp.spi.service.BpmnProcess;
import io.vanillabp.spi.service.MultiInstanceElement;
import io.vanillabp.spi.service.TaskEvent;
import io.vanillabp.spi.service.TaskId;
import io.vanillabp.spi.service.WorkflowService;
import io.vanillabp.spi.service.WorkflowStartedByBpms;
import io.vanillabp.spi.service.WorkflowTask;

/**
 * Incoming half of the contact with the BPMS: the process tells the application what to do, and
 * the cockpit adapter asks what the Business Cockpit shows about the case.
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
    workflowAggregateClass = Aggregate.class,
    bpmnProcess = @BpmnProcess(bpmnProcessId = "portfolio_review"))
public class WorkflowTaskHandler {

  /** The BPMN id of the timer start event "Review is due". The BPMS fires it, nobody calls it. */
  public static final String REVIEW_IS_DUE = "Start_ReviewIsDue";

  /** The id of the multi-instance section "Review loan" in the model: one run per selected loan. */
  private static final String REVIEW_LOAN = "Sub_ReviewLoan";

  /** The groups whose members see a portfolio review in the case list. */
  static final List<String> GROUPS_WHO_SEE_A_REVIEW = List.of(Groups.RISK_MANAGERS, Groups.RISK_TEAM);

  /** The key of the kind in the details of a case. A column of the case list reads it. */
  public static final String KIND = "kind";

  /** The key of the number of selected loans in the details of a case. */
  public static final String LOANS = "loans";

  /** The key of the number of loans at risk in the details of a case. */
  public static final String LOANS_AT_RISK = "loansAtRisk";

  /** The key of the status in the details of a case. */
  public static final String STATUS = "status";

  /** The key of the loan account number in the details of a task. */
  public static final String LOAN_ACCOUNT_NUMBER = "loanAccountNumber";

  /** The key of the customer in the details of a task. */
  public static final String CUSTOMER = "customer";

  /** The key of the last known score in the details of a task. */
  public static final String OLD_SCORE = "oldScore";

  /** The key of the new score in the details of a task. */
  public static final String NEW_SCORE = "newScore";

  @Autowired
  private Service portfolioReviews;

  @Autowired
  private AssessmentService assessments;

  @Autowired
  private ReviewedLoans reviewedLoans;

  @Autowired
  private LoanMaintenanceProperties properties;

  @Autowired
  private Clock clock;

  /**
   * The timer start event "Review is due" fired. The method builds the aggregate of a scheduled
   * review, and VanillaBP saves it before the process goes on. The message start event "Portfolio
   * review requested" has no method: the application starts it through {@link Workflow}.
   *
   * @return The new review.
   */
  @WorkflowStartedByBpms(id = REVIEW_IS_DUE)
  public Aggregate reviewIsDue() {

    return portfolioReviews.scheduled();

  }

  /**
   * The process reached "Select loans for review".
   *
   * @param review The review.
   */
  @WorkflowTask
  public void selectLoans(
      final Aggregate review) {

    portfolioReviews.selectLoans(review);

  }

  /**
   * The process reached "Request credit check" in the run for one loan. The runs are at the same
   * time, each for another loan.
   *
   * @param review            The review.
   * @param loanAccountNumber The loan this run reviews: the element of the loop.
   */
  @WorkflowTask
  public void requestCreditCheck(
      final Aggregate review,
      @MultiInstanceElement(REVIEW_LOAN) final String loanAccountNumber) {

    portfolioReviews.requestCreditCheck(review, loanAccountNumber);

  }

  /**
   * The BPMS opens the user task "Assess loan at risk" for one loan, and may take it away again. The
   * business code keeps the id of the task with the loan on {@code CREATED} and marks it on
   * {@code CANCELED}. Returning does not complete the task: the form does, through
   * {@link ApiController}.
   *
   * @param review            The review.
   * @param taskId            The id the BPMS gave the user task.
   * @param event             Whether the task was created or canceled.
   * @param loanAccountNumber The loan this run reviews: the element of the loop.
   */
  @WorkflowTask
  public void assessLoanAtRisk(
      final Aggregate review,
      @TaskId final String taskId,
      @TaskEvent final TaskEvent.Event event,
      @MultiInstanceElement(REVIEW_LOAN) final String loanAccountNumber) {

    switch (event) {
      case CREATED -> assessments.opened(review, loanAccountNumber, taskId);
      case CANCELED -> assessments.canceled(taskId);
      default -> throw new IllegalStateException("The user task 'Assess loan at risk' of portfolio review '"
          + review.getReviewNumber()
          + "' got the event "
          + event);
    }

  }

  /**
   * What the cockpit shows about the user task "Assess loan at risk". The task belongs to the risk
   * team, so the candidate group is {@code RISK_TEAM} and nobody is assigned. It is due 5 days after
   * it opened, and the cockpit notifies as each user set it. The title says what happened and to whom.
   *
   * @param review            The review.
   * @param details           What the BPMS reported, to be completed here.
   * @param loanAccountNumber The loan of this task: the element of the loop.
   * @return The details to report.
   */
  @UserTaskDetailsProvider(taskDefinition = "assessLoanAtRisk")
  public UserTaskDetails assessLoanAtRiskDetails(
      final Aggregate review,
      final PrefilledUserTaskDetails details,
      @MultiInstanceElement(REVIEW_LOAN) final String loanAccountNumber) {

    final var loan = reviewedLoans
        .findById(ReviewedLoan.idOf(review.getReviewNumber(), loanAccountNumber))
        .orElseThrow();
    details.setInitiator(review.getRequestedBy());
    details.setCandidateGroups(List.of(Groups.RISK_TEAM));
    details.setDueDate(OffsetDateTime
        .now(clock)
        .plus(properties.assessLoanAtRiskWithin()));
    details.setNotificationDelivery(NotificationDelivery.USER_CONFIG);
    details.setTitle(PortfolioReviewTitle.assessLoanAtRisk(loan));
    final var columns = new HashMap<String, Object>();
    columns.put(CUSTOMER, loan.getCustomerName());
    columns.put(LOAN_ACCOUNT_NUMBER, loan.getLoanAccountNumber());
    columns.put(OLD_SCORE, loan.getOldScore());
    columns.put(NEW_SCORE, loan.getNewScore());
    details.setDetails(columns);
    // The register of loans holds no phone number, so the text has none.
    details.setDetailsFulltextSearch(String.join(" ",
        loan.getCustomerName(),
        loan.getCustomerNumber(),
        loan.getLoanAccountNumber(),
        review.getReviewNumber()));
    details.setAdmittedUsers(loan.workedOnUsers());

    return details;

  }

  /**
   * The process reached "Record review result" in the run for one loan.
   *
   * @param review            The review.
   * @param loanAccountNumber The loan this run reviews: the element of the loop.
   */
  @WorkflowTask
  public void recordReviewResult(
      final Aggregate review,
      @MultiInstanceElement(REVIEW_LOAN) final String loanAccountNumber) {

    portfolioReviews.recordReviewResult(review, loanAccountNumber);

  }

  /**
   * The process reached "Send review report": the runs of every loan are done.
   *
   * @param review The review.
   */
  @WorkflowTask
  public void sendReviewReport(
      final Aggregate review) {

    portfolioReviews.sendReviewReport(review);

  }

  /**
   * Says what the Business Cockpit shows about a portfolio review. The cockpit adapter calls it for
   * every report: when the case starts, changes and ends. The method only reads the aggregate.
   *
   * @param review  The review.
   * @param details What the cockpit adapter already knows about the case.
   * @return The details to report.
   */
  @WorkflowDetailsProvider
  public WorkflowDetails workflowDetails(
      final Aggregate review,
      final PrefilledWorkflowDetails details) {

    details.setInitiator(review.getRequestedBy());
    details.setTitle(PortfolioReviewTitle.of(review));
    details.setAccessibleToGroups(GROUPS_WHO_SEE_A_REVIEW);

    final var columns = new HashMap<String, Object>();
    columns.put(KIND, Map.of(
        "en", review.getKind().english(),
        "de", review.getKind().german()));
    columns.put(LOANS, review.getLoansSelected());
    columns.put(LOANS_AT_RISK, review.getLoansAtRisk().size());
    columns.put(STATUS, Map.of(
        "en", review.getStatus().english(),
        "de", review.getStatus().german()));
    details.setDetails(columns);

    return details;

  }

}
