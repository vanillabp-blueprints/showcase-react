package com.acme.bank.loanapproval;

import java.time.Clock;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.acme.bank.loanapproval.config.LoanApprovalProperties;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.LoanRejectionReason;
import com.acme.bank.loanapproval.model.usertask.CallCustomerTaskData;
import com.acme.bank.loanapproval.model.usertask.Task;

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
import io.vanillabp.spi.service.TaskParam;
import io.vanillabp.spi.service.WorkflowService;
import io.vanillabp.spi.service.WorkflowTask;

/**
 * Incoming half of the contact with the BPMS: the process tells the application what to do, and
 * the cockpit adapter asks what the Business Cockpit shows about a case.
 *
 * <p>
 * There is no {@code @Transactional} here. VanillaBP loads the aggregate, runs the method and
 * saves the aggregate in one transaction it owns.
 * </p>
 *
 * @see <a href="https://github.com/vanillabp/spi-for-java/wiki/Wiring-a-task">Wire up a task</a>
 * @see <a href=
 *      "https://github.com/vanillabp/business-cockpit/wiki/Reporting-workflows-and-user-tasks">Reporting
 *      workflows and user tasks</a>
 */
@Component
@WorkflowService(
    workflowAggregateClass = Aggregate.class,
    bpmnProcess = @BpmnProcess(bpmnProcessId = "loan_approval"),
    // The document check is a section of the loan request, called from it. It has no aggregate of
    // its own, so its tasks belong to this class.
    secondaryBpmnProcesses = @BpmnProcess(bpmnProcessId = "document_check"))
public class WorkflowTaskHandler {

  /** The groups whose members see a loan request in the case list. */
  static final List<String> GROUPS_WHO_SEE_A_LOAN_REQUEST =
      List.of("ADVISORS", "TEAM_LEADS", "BACK_OFFICE", "RISK_TEAM", "APPROVERS");

  /** The id of the multi-instance user task "Check document" in the model. */
  private static final String CHECK_DOCUMENT = "Task_CheckDocument";

  /** The id of the multi-instance service task "Send contract copy" in the model. */
  private static final String SEND_CONTRACT_COPY = "Task_SendContractCopy";

  /** The id of the multi-instance section "Get partner offer" in the model: one run per partner bank. */
  private static final String GET_PARTNER_OFFER = "Sub_GetPartnerOffer";

  /** The key of the customer's name in the details of a case. A column of the case list reads it. */
  public static final String CUSTOMER = "customer";

  /** The key of the amount in the details of a case. */
  public static final String AMOUNT = "amount";

  /** The key of the status in the details of a case. */
  public static final String STATUS = "status";

  /** The key of the advisor in the details of a case. */
  public static final String ADVISOR = "advisor";

  /** The key of the loan account number in the details of a case. It is there once the loan is paid out. */
  public static final String LOAN_ACCOUNT_NUMBER = "loanAccountNumber";

  /** The key of the risk class in the details of a case and of its tasks. It is there once the class is known. */
  public static final String RISK_CLASS = "riskClass";

  /** The key of the promised answer date in the details of a case and of its tasks. */
  public static final String PROMISED_ANSWER_DATE = "promisedAnswerDate";

  @Autowired
  private Service loanApproval;

  @Autowired
  private ContractService contracts;

  @Autowired
  private PartnerOfferService partnerOffers;

  @Autowired
  private PayoutService payouts;

  @Autowired
  private WithdrawalService withdrawals;

  @Autowired
  private MissingDocumentsService missingDocuments;

  @Autowired
  private RejectionService rejections;

  @Autowired
  private RiskAssessmentService riskAssessments;

  @Autowired
  private ApprovalService approvals;

  @Autowired
  private LoanApprovalProperties properties;

  @Autowired
  private Clock clock;

  /**
   * The BPMS opens the user task "Call customer", and may take it away again. The business code
   * adds a row for the task on {@code CREATED} and marks it on {@code CANCELED}. Returning does
   * not complete the task: the form does, through {@link ApiController}.
   *
   * @param loanRequest The loan request.
   * @param taskId      The id the BPMS gave the user task.
   * @param event       Whether the task was created or canceled.
   */
  @WorkflowTask
  public void callCustomer(
      final Aggregate loanRequest,
      @TaskId final String taskId,
      @TaskEvent final TaskEvent.Event event) {

    switch (event) {
      case CREATED -> loanApproval.callCustomerOpened(loanRequest, taskId);
      case CANCELED -> loanApproval.taskCanceled(loanRequest, taskId);
      default -> throw new IllegalStateException("The user task 'Call customer' of loan request '"
          + loanRequest.getLoanRequestNumber()
          + "' got the event "
          + event);
    }

  }

  /**
   * The process reached "Request missing documents", after the document check found documents
   * missing or rejected.
   *
   * @param loanRequest The loan request.
   */
  @WorkflowTask
  public void requestMissingDocuments(
      final Aggregate loanRequest) {

    missingDocuments.request(loanRequest);

  }

  /**
   * The process reached "Send closing letter": the deadline for the missing documents passed.
   *
   * @param loanRequest The loan request.
   */
  @WorkflowTask
  public void sendClosingLetter(
      final Aggregate loanRequest) {

    missingDocuments.close(loanRequest);

  }

  /**
   * The process reached "Send rejection letter". Why the loan request is rejected arrives as the
   * parameter {@code reason}, which the input mapping of the task brings into its scope.
   *
   * @param loanRequest The loan request.
   * @param reason      The name of the reason.
   */
  @WorkflowTask
  public void sendRejectionLetter(
      final Aggregate loanRequest,
      @TaskParam("reason") final String reason) {

    rejections.reject(loanRequest, LoanRejectionReason.valueOf(reason));

  }

  /**
   * The process escalated a very large loan to the head of lending, and goes on with "Assess
   * risk" at the same time.
   *
   * @param loanRequest The loan request.
   */
  @WorkflowTask
  public void informHeadOfLending(
      final Aggregate loanRequest) {

    riskAssessments.informHeadOfLending(loanRequest);

  }

  /**
   * The process reached "Request credit check": the loan request asks for a credit check, a case
   * of its own, and then waits for its result.
   *
   * @param loanRequest The loan request.
   */
  @WorkflowTask
  public void requestCreditCheck(
      final Aggregate loanRequest) {

    loanApproval.requestCreditCheck(loanRequest);

  }

  /**
   * The process reached "Record risk class", right after the decision table decided. What the
   * table decided arrives as the parameter {@code riskClass}, which the input mapping of the task
   * brings into its scope.
   *
   * @param loanRequest The loan request.
   * @param riskClass   The risk class the decision table decided.
   */
  @WorkflowTask
  public void recordRiskClass(
      final Aggregate loanRequest,
      @TaskParam("riskClass") final String riskClass) {

    loanApproval.riskClassDecided(loanRequest, riskClass);

  }

  /**
   * The process reached "Await interest rates", the step in front of the catch event: the loan
   * request is about to wait, and the status says so.
   *
   * @param loanRequest The loan request.
   */
  @WorkflowTask
  public void awaitInterestRates(
      final Aggregate loanRequest) {

    loanApproval.awaitInterestRates(loanRequest);

  }

  /**
   * The process reached "Prepare loan offer", right after treasury's publication.
   *
   * @param loanRequest The loan request.
   */
  @WorkflowTask
  public void prepareLoanOffer(
      final Aggregate loanRequest) {

    loanApproval.prepareLoanOffer(loanRequest);

  }

  /**
   * The process reached "Send contract for signing", right after the offer is prepared.
   *
   * @param loanRequest The loan request.
   */
  @WorkflowTask
  public void sendContractForSigning(
      final Aggregate loanRequest) {

    contracts.sendForSigning(loanRequest);

  }

  /**
   * The process reached "Send offer expired letter", after the 14 days passed without an answer.
   *
   * @param loanRequest The loan request.
   */
  @WorkflowTask
  public void sendOfferExpiredLetter(
      final Aggregate loanRequest) {

    contracts.expireOffer(loanRequest);

  }

  /**
   * The process reached "Record withdrawal", at the start of the event subprocess which ended
   * whatever the case was doing.
   *
   * @param loanRequest The loan request.
   */
  @WorkflowTask
  public void recordWithdrawal(
      final Aggregate loanRequest) {

    withdrawals.record(loanRequest);

  }

  /**
   * The process reached "Confirm withdrawal", right after the withdrawal was recorded.
   *
   * @param loanRequest The loan request.
   */
  @WorkflowTask
  public void confirmWithdrawal(
      final Aggregate loanRequest) {

    withdrawals.confirm(loanRequest);

  }

  /**
   * The process reached "Await withdrawal period", the step in front of the timer: the loan is
   * about to wait, and the status says so.
   *
   * @param loanRequest The loan request.
   */
  @WorkflowTask
  public void awaitWithdrawalPeriod(
      final Aggregate loanRequest) {

    payouts.awaitWithdrawalPeriod(loanRequest);

  }

  /**
   * The process reached "Await payout run", the step in front of the timer "Next payout run".
   *
   * @param loanRequest The loan request.
   */
  @WorkflowTask
  public void awaitPayoutRun(
      final Aggregate loanRequest) {

    payouts.awaitPayoutRun(loanRequest);

  }

  /**
   * The process reached "Pay out loan": the payout run has come.
   *
   * @param loanRequest The loan request.
   */
  @WorkflowTask
  public void payOutLoan(
      final Aggregate loanRequest) {

    payouts.payOut(loanRequest);

  }

  /**
   * The process reached "Register loan for portfolio review", right after the payout.
   *
   * @param loanRequest The loan request.
   */
  @WorkflowTask
  public void registerLoan(
      final Aggregate loanRequest) {

    payouts.registerLoan(loanRequest);

  }

  /**
   * The BPMS opens the user task "Check contract", and may take it away again. The business code
   * adds a row for the task on {@code CREATED} and marks it on {@code CANCELED}. Returning does
   * not complete the task: the form does, through {@link ApiController}.
   *
   * @param loanRequest The loan request.
   * @param taskId      The id the BPMS gave the user task.
   * @param event       Whether the task was created or canceled.
   */
  @WorkflowTask
  public void checkContract(
      final Aggregate loanRequest,
      @TaskId final String taskId,
      @TaskEvent final TaskEvent.Event event) {

    switch (event) {
      case CREATED -> contracts.checkContractOpened(loanRequest, taskId);
      case CANCELED -> loanApproval.taskCanceled(loanRequest, taskId);
      default -> throw new IllegalStateException("The user task 'Check contract' of loan request '"
          + loanRequest.getLoanRequestNumber()
          + "' got the event "
          + event);
    }

  }

  /**
   * The BPMS opens the user task "Assess risk", and may take it away again. The business code adds
   * a row for the task on {@code CREATED} and marks it on {@code CANCELED}. Returning does not
   * complete the task: the form does, through {@link ApiController}.
   *
   * @param loanRequest The loan request.
   * @param taskId      The id the BPMS gave the user task.
   * @param event       Whether the task was created or canceled.
   */
  @WorkflowTask
  public void assessRisk(
      final Aggregate loanRequest,
      @TaskId final String taskId,
      @TaskEvent final TaskEvent.Event event) {

    switch (event) {
      case CREATED -> riskAssessments.assessRiskOpened(loanRequest, taskId);
      case CANCELED -> loanApproval.taskCanceled(loanRequest, taskId);
      default -> throw new IllegalStateException("The user task 'Assess risk' of loan request '"
          + loanRequest.getLoanRequestNumber()
          + "' got the event "
          + event);
    }

  }

  /**
   * What the cockpit shows about the user task "Assess risk". The task belongs to the risk team,
   * so the candidate group is {@code RISK_TEAM} and nobody is assigned. The cockpit sends no
   * notification: the risk team works from its shared mailbox and gets one mail when the task
   * opens, and two messages about one task teach people to ignore both. It is due two days after
   * it opened.
   *
   * @param loanRequest The loan request.
   * @param details     What the BPMS reported, to be completed here.
   * @return The details to report.
   */
  @UserTaskDetailsProvider(taskDefinition = "assessRisk")
  public UserTaskDetails assessRiskDetails(
      final Aggregate loanRequest,
      final PrefilledUserTaskDetails details) {

    details.setInitiator(loanRequest.getLastActionBy());
    details.setCandidateGroups(List.of(Groups.RISK_TEAM));
    details.setDueDate(OffsetDateTime
        .now(clock)
        .plus(properties.assessRiskWithin()));
    details.setNotificationDelivery(NotificationDelivery.SUPPRESS);
    details.setTitle(CaseTitle.assessRisk(loanRequest));
    details.setDetails(taskColumns(loanRequest));
    findersOfTask(loanRequest, details);

    return details;

  }

  /**
   * The BPMS opens the user task "Approve loan", and may take it away again. The business code adds
   * a row for the task on {@code CREATED} and marks it on {@code CANCELED}. Returning does not
   * complete the task: the form does, through {@link ApiController}.
   *
   * @param loanRequest The loan request.
   * @param taskId      The id the BPMS gave the user task.
   * @param event       Whether the task was created or canceled.
   */
  @WorkflowTask
  public void approveLoan(
      final Aggregate loanRequest,
      @TaskId final String taskId,
      @TaskEvent final TaskEvent.Event event) {

    switch (event) {
      case CREATED -> approvals.approveLoanOpened(loanRequest, taskId);
      case CANCELED -> loanApproval.taskCanceled(loanRequest, taskId);
      default -> throw new IllegalStateException("The user task 'Approve loan' of loan request '"
          + loanRequest.getLoanRequestNumber()
          + "' got the event "
          + event);
    }

  }

  /**
   * What the cockpit shows about the user task "Approve loan". The task belongs to the approvers,
   * so the candidate group is {@code APPROVERS} and nobody is assigned. Four eyes: the analyst who
   * assessed the risk of this loan and the user who requested it are excluded, so the cockpit does
   * not offer the task to them. The task is due on the promised answer date, at the end of that day
   * in the time zone of the bank. Every approver is notified, whatever their own settings say.
   *
   * @param loanRequest The loan request.
   * @param details     What the BPMS reported, to be completed here.
   * @return The details to report.
   */
  @UserTaskDetailsProvider(taskDefinition = "approveLoan")
  public UserTaskDetails approveLoanDetails(
      final Aggregate loanRequest,
      final PrefilledUserTaskDetails details) {

    details.setInitiator(loanRequest.getLastActionBy());
    details.setCandidateGroups(List.of(Groups.APPROVERS));
    details.setExcludedCandidateUsers(approvals.excludedFromApproving(loanRequest));
    details.setDueDate(loanRequest
        .getPromisedAnswerDate()
        .atTime(LocalTime.of(23, 59, 59))
        .atZone(properties.payoutRunZone())
        .toOffsetDateTime());
    details.setNotificationDelivery(NotificationDelivery.FORCE);
    details.setTitle(CaseTitle.approveLoan(loanRequest));
    details.setDetails(taskColumns(loanRequest));
    findersOfTask(loanRequest, details);

    return details;

  }

  /**
   * The process reached "Determine partner banks", the step in front of "Get partner offer": the
   * loan request is about to wait for the partner banks, and the status says so.
   *
   * @param loanRequest The loan request.
   */
  @WorkflowTask
  public void determinePartnerBanks(
      final Aggregate loanRequest) {

    partnerOffers.determinePartnerBanks(loanRequest);

  }

  /**
   * The process reached "Request partner offer" in the run for one partner bank. The runs are at
   * the same time, each for another partner bank.
   *
   * @param loanRequest   The loan request.
   * @param partnerBankId The partner bank this run asks: the element of the loop.
   */
  @WorkflowTask
  public void requestPartnerOffer(
      final Aggregate loanRequest,
      @MultiInstanceElement(GET_PARTNER_OFFER) final String partnerBankId) {

    partnerOffers.requestOffer(loanRequest, partnerBankId);

  }

  /**
   * The timer "2 days" of the run for one partner bank fired: the partner bank has not answered.
   *
   * @param loanRequest   The loan request.
   * @param partnerBankId The partner bank this run waits for: the element of the loop.
   */
  @WorkflowTask
  public void remindPartnerBank(
      final Aggregate loanRequest,
      @MultiInstanceElement(GET_PARTNER_OFFER) final String partnerBankId) {

    partnerOffers.remindPartnerBank(loanRequest, partnerBankId);

  }

  /**
   * The timer "3 days" of the run for one partner bank fired: the partner bank has still not answered.
   *
   * @param loanRequest   The loan request.
   * @param partnerBankId The partner bank this run waits for: the element of the loop.
   */
  @WorkflowTask
  public void recordMissingAnswer(
      final Aggregate loanRequest,
      @MultiInstanceElement(GET_PARTNER_OFFER) final String partnerBankId) {

    partnerOffers.recordMissingAnswer(loanRequest, partnerBankId);

  }

  /**
   * The process reached "Choose best offer": every partner bank answered.
   *
   * @param loanRequest The loan request.
   */
  @WorkflowTask
  public void chooseBestOffer(
      final Aggregate loanRequest) {

    partnerOffers.chooseBestOffer(loanRequest);

  }

  /**
   * The process reached "Send contract copy" for one recipient. The recipients come one after the
   * other, the customer first.
   *
   * @param loanRequest The loan request.
   * @param recipient   Who gets this copy: the element of the loop.
   */
  @WorkflowTask
  public void sendContractCopy(
      final Aggregate loanRequest,
      @MultiInstanceElement(SEND_CONTRACT_COPY) final String recipient) {

    contracts.sendCopy(loanRequest, recipient);

  }

  /**
   * What the cockpit shows about the user task "Check contract". The task belongs to the back
   * office, so the candidate group is {@code BACK_OFFICE} and nobody is assigned: the first clerk
   * who claims it works on it. It is due two days after it opened.
   *
   * @param loanRequest The loan request.
   * @param details     What the BPMS reported, to be completed here.
   * @return The details to report.
   */
  @UserTaskDetailsProvider(taskDefinition = "checkContract")
  public UserTaskDetails checkContractDetails(
      final Aggregate loanRequest,
      final PrefilledUserTaskDetails details) {

    details.setInitiator(loanRequest.getLastActionBy());
    details.setCandidateGroups(List.of(Groups.BACK_OFFICE));
    details.setDueDate(OffsetDateTime
        .now(clock)
        .plus(properties.checkContractWithin()));
    details.setNotificationDelivery(NotificationDelivery.USER_CONFIG);
    details.setTitle(CaseTitle.checkContract(loanRequest));
    details.setDetails(taskColumns(loanRequest));
    findersOfTask(loanRequest, details);

    return details;

  }

  /**
   * What the cockpit shows about the user task "Call customer". The task belongs to the advisor
   * of the case, so it is assigned to the advisor. Any member of {@code ADVISORS} may take it
   * over, so that is its candidate group. It is due one day after the request.
   *
   * <p>
   * The initiator is the user who caused the report. When an advisor requests the loan for a
   * customer they advise themselves, the cockpit does not notify them about the call. Each user
   * decides in the cockpit whether to get notified about the others.
   * </p>
   *
   * @param loanRequest The loan request.
   * @param details     What the BPMS reported, to be completed here.
   * @return The details to report.
   */
  @UserTaskDetailsProvider(taskDefinition = "callCustomer")
  public UserTaskDetails callCustomerDetails(
      final Aggregate loanRequest,
      final PrefilledUserTaskDetails details) {

    details.setInitiator(loanRequest.getLastActionBy());
    details.setAssignee(loanRequest.getAdvisor());
    details.setCandidateGroups(List.of(Groups.ADVISORS));
    details.setDueDate(loanRequest
        .getRequestedAt()
        .plus(properties.callCustomerWithin()));
    details.setNotificationDelivery(NotificationDelivery.USER_CONFIG);
    details.setTitle(CaseTitle.callCustomer(loanRequest));
    details.setDetails(taskColumns(loanRequest));
    findersOfTask(loanRequest, details);
    // A call which did not reach the customer: the task comes back at the follow-up date, and the
    // title counts the attempt.
    loanRequest
        .getTask(details.getId())
        .map(Task::<CallCustomerTaskData>getData)
        .filter(call -> call.callAgainAt() != null)
        .ifPresent(call -> {
          details.setFollowUpDate(call.callAgainAt());
          details.setTitle(CaseTitle.callCustomerAgain(loanRequest, call.attempts()));
        });

    return details;

  }

  /**
   * The BPMS opens one user task "Check document" per document which was not checked yet, all of
   * them at the same time, and may take one away again. The business code adds a row for the task
   * on {@code CREATED} and marks it on {@code CANCELED}. Returning does not complete the task: the
   * form does, through {@link ApiController}.
   *
   * @param loanRequest      The loan request.
   * @param taskId           The id the BPMS gave the user task.
   * @param event            Whether the task was created or canceled.
   * @param archiveReference The document of this task: the element of the loop.
   */
  @WorkflowTask
  public void checkDocument(
      final Aggregate loanRequest,
      @TaskId final String taskId,
      @TaskEvent final TaskEvent.Event event,
      @MultiInstanceElement(CHECK_DOCUMENT) final String archiveReference) {

    switch (event) {
      case CREATED -> loanApproval.checkDocumentOpened(loanRequest, taskId, archiveReference);
      case CANCELED -> loanApproval.taskCanceled(loanRequest, taskId);
      default -> throw new IllegalStateException("The user task 'Check document' of loan request '"
          + loanRequest.getLoanRequestNumber()
          + "' got the event "
          + event);
    }

  }

  /**
   * What the cockpit shows about the user task "Check document". The task belongs to the back
   * office, so the candidate group is {@code BACK_OFFICE} and nobody is assigned: the first clerk
   * who claims it works on it. It is due two days after it opened.
   *
   * @param loanRequest      The loan request.
   * @param details          What the BPMS reported, to be completed here.
   * @param archiveReference The document of this task.
   * @return The details to report.
   */
  @UserTaskDetailsProvider(taskDefinition = "checkDocument")
  public UserTaskDetails checkDocumentDetails(
      final Aggregate loanRequest,
      final PrefilledUserTaskDetails details,
      @MultiInstanceElement(CHECK_DOCUMENT) final String archiveReference) {

    final var document = loanRequest
        .getDocuments()
        .stream()
        .filter(handedIn -> handedIn
            .archiveReference()
            .equals(archiveReference))
        .findFirst()
        .orElseThrow();
    details.setInitiator(loanRequest.getLastActionBy());
    details.setCandidateGroups(List.of(Groups.BACK_OFFICE));
    details.setDueDate(OffsetDateTime
        .now(clock)
        .plus(properties.checkDocumentWithin()));
    details.setNotificationDelivery(NotificationDelivery.USER_CONFIG);
    details.setTitle(CaseTitle.checkDocument(loanRequest, document.documentType()));
    details.setDetails(taskColumns(loanRequest));
    findersOfTask(loanRequest, details);

    return details;

  }

  /**
   * Says what the Business Cockpit shows about a case. The cockpit adapter calls it for every
   * report of a loan request: when it starts, when it changes and when it ends. The method only
   * reads the aggregate. The cockpit never gets the aggregate itself, only what this method hands
   * over.
   *
   * @param loanRequest The loan request.
   * @param details     What the cockpit adapter already knows about the case.
   * @return The details to report.
   */
  @WorkflowDetailsProvider
  public WorkflowDetails workflowDetails(
      final Aggregate loanRequest,
      final PrefilledWorkflowDetails details) {

    details.setInitiator(loanRequest.getLastActionBy());
    details.setTitle(CaseTitle.of(loanRequest));
    details.setAccessibleToGroups(GROUPS_WHO_SEE_A_LOAN_REQUEST);
    details.setDetailsFulltextSearch(searchTextOf(loanRequest));

    final var columns = new HashMap<String, Object>();
    columns.put(CUSTOMER, loanRequest.customerName());
    columns.put(AMOUNT, CaseTitle.amountPerLanguage(loanRequest.getAmount()));
    columns.put(STATUS, Map.of(
        "en", loanRequest.getStatus().english(),
        "de", loanRequest.getStatus().german()));
    columns.put(ADVISOR, loanRequest.getAdvisor());
    putRiskClass(columns, loanRequest);
    if (loanRequest.getLoanAccountNumber() != null) {
      columns.put(LOAN_ACCOUNT_NUMBER, loanRequest.getLoanAccountNumber());
    }
    details.setDetails(columns);

    return details;

  }

  /**
   * What lets a user find the task and read it later: the text the search looks in, and the users
   * who worked on the task, who stay admitted to it after they left the group.
   */
  private static void findersOfTask(
      final Aggregate loanRequest,
      final PrefilledUserTaskDetails details) {

    details.setDetailsFulltextSearch(searchTextOf(loanRequest));
    details.setAdmittedUsers(loanRequest
        .getTask(details.getId())
        .map(Task::workedOnUsers)
        .orElse(List.of()));

  }

  /** The text the search finds a loan request or one of its tasks by: customer, phone and number. */
  private static String searchTextOf(
      final Aggregate loanRequest) {

    return CaseSearchText.withPhone(
        loanRequest.customerName(),
        loanRequest.getCustomerNumber(),
        loanRequest.getCustomerPhone(),
        loanRequest.getLoanRequestNumber());

  }

  /** The values the columns of the task list show: the customer, the amount, the advisor and the date. */
  private static Map<String, Object> taskColumns(
      final Aggregate loanRequest) {

    final var columns = new HashMap<String, Object>();
    columns.put(CUSTOMER, loanRequest.customerName());
    columns.put(AMOUNT, CaseTitle.amountPerLanguage(loanRequest.getAmount()));
    columns.put(ADVISOR, loanRequest.getAdvisor());
    columns.put(PROMISED_ANSWER_DATE, loanRequest
        .getPromisedAnswerDate()
        .toString());
    putRiskClass(columns, loanRequest);
    return columns;

  }

  /** The risk class in both languages, once the decision table decided it. Before that the column is empty. */
  private static void putRiskClass(
      final Map<String, Object> columns,
      final Aggregate loanRequest) {

    final var riskClass = loanRequest.getRiskClass();
    if (riskClass != null) {
      columns.put(RISK_CLASS, Map.of("en", riskClass.english(), "de", riskClass.german()));
    }

  }

}
