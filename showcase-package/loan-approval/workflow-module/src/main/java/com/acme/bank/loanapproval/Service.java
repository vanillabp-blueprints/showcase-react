package com.acme.bank.loanapproval;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.externalsystems.corebanking.CoreBanking;
import com.acme.bank.externalsystems.corebanking.Customer;
import com.acme.bank.externalsystems.correspondence.Correspondence;
import com.acme.bank.externalsystems.correspondence.Letter;
import com.acme.bank.externalsystems.correspondence.Recipient;
import com.acme.bank.externalsystems.correspondence.Template;
import com.acme.bank.externalsystems.creditrating.Inquiry;
import com.acme.bank.loanapproval.LoanRequestRefusedException.Problem;
import com.acme.bank.loanapproval.config.LoanApprovalAutoConfiguration;
import com.acme.bank.loanapproval.config.LoanApprovalProperties;
import com.acme.bank.loanapproval.creditcheck.Asker;
import com.acme.bank.loanapproval.creditcheck.CreditCheckRequest;
import com.acme.bank.loanapproval.creditcheck.CreditCheckService;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.CheckDecision;
import com.acme.bank.loanapproval.model.DocumentHandedIn;
import com.acme.bank.loanapproval.model.LoanRequestCounter;
import com.acme.bank.loanapproval.model.LoanRequestCounters;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.RiskClass;
import com.acme.bank.loanapproval.rates.Annuity;
import com.acme.bank.loanapproval.model.usertask.CallCustomerTaskData;
import com.acme.bank.loanapproval.model.usertask.CheckDocumentTaskData;
import com.acme.bank.loanapproval.model.usertask.Task;
import com.acme.bank.loanapproval.model.AggregateRepository;

import io.vanillabp.cockpit.support.usertask.BcTaskNotOpenException;
import io.vanillabp.cockpit.support.usertask.BcUnknownTaskException;
import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the module. It never touches VanillaBP: the process is reached through
 * {@link Workflow}, and the BPMS reaches the module through {@link WorkflowTaskHandler}.
 */
@Slf4j
@org.springframework.stereotype.Service
@Transactional
public class Service {

  @Autowired
  private CoreBanking coreBanking;

  @Autowired
  private LoanRequestCounters counters;

  @Autowired
  private LoanApprovalProperties properties;

  @Autowired
  private Clock clock;

  @Autowired
  private Workflow workflow;

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private CreditCheckService creditChecks;

  @Autowired
  private Correspondence correspondence;

  @Autowired
  private InterestRateService interestRates;

  /**
   * The id of this workflow module, as the cockpit knows it.
   *
   * @return The id.
   */
  public String moduleId() {

    return LoanApprovalAutoConfiguration.WORKFLOW_MODULE_ID;

  }

  /**
   * Looks a customer up, so the form can show the name before the advisor presses the button.
   *
   * @param customerNumber The number the advisor typed.
   * @return The customer, or empty if core banking has nobody with this number.
   */
  @Transactional(readOnly = true)
  public Optional<Customer> customer(
      final String customerNumber) {

    return coreBanking.customer(customerNumber);

  }

  /**
   * An advisor requests a loan for a customer. The bank reads the customer, gives the request
   * its number, promises an answer and starts the process at "Loan requested".
   *
   * @param form What the advisor typed.
   * @return The number of the new loan request.
   * @throws LoanRequestRefusedException If a value is wrong. Nothing is created then.
   */
  public String request(
      final LoanRequestForm form) {

    final var problems = new ArrayList<>(LoanRequestRules.problemsOf(form));
    // Core banking is asked only for a number which has the right format.
    final var numberIsWellFormed = problems
        .stream()
        .noneMatch(problem -> LoanRequestRules.CUSTOMER_NUMBER.equals(problem.field()));
    final var customer = numberIsWellFormed
        ? coreBanking.customer(form.customerNumber())
        : Optional.<Customer>empty();
    if (numberIsWellFormed && customer.isEmpty()) {
      problems.add(new Problem(LoanRequestRules.CUSTOMER_NUMBER, "UNKNOWN"));
    }
    if (!problems.isEmpty()) {
      throw new LoanRequestRefusedException(problems);
    }

    final var requestedAt = OffsetDateTime.now(clock);
    final var loanRequest = Aggregate
        .builder()
        .loanRequestNumber(nextLoanRequestNumber(requestedAt.getYear()))
        .status(LoanRequestStatus.REQUESTED)
        .requestedBy(form.requestedBy())
        .lastActionBy(form.requestedBy())
        .requestedAt(requestedAt)
        .promisedAnswerDate(requestedAt
            .plus(properties.promisedAnswer())
            .toLocalDate())
        .amount(form.amount())
        .termMonths(form.termMonths())
        .purpose(form.purpose())
        .documents(new ArrayList<>(form.documents()))
        .build();
    takeOver(customer.get(), loanRequest);

    workflow.loanRequested(loanRequest);

    log.info("Loan request '{}' of customer '{}' was taken from '{}'",
        loanRequest.getLoanRequestNumber(),
        loanRequest.getCustomerNumber(),
        loanRequest.getRequestedBy());

    return loanRequest.getLoanRequestNumber();

  }

  /**
   * The process opened the user task "Call customer". It becomes a row of its own next to the
   * loan request, with an empty form.
   *
   * @param loanRequest The loan request.
   * @param taskId      The id of the user task just created.
   */
  public void callCustomerOpened(
      final Aggregate loanRequest,
      final String taskId) {

    loanRequest.addTask(Task.opened(taskId, CallCustomerTaskData.empty()));

    log.info("Loan request '{}' waits for '{}' to call the customer", loanRequest.getLoanRequestNumber(),
        loanRequest.getAdvisor());

  }

  /**
   * The process took a user task away before somebody completed it.
   *
   * @param loanRequest The loan request.
   * @param taskId      The id of the user task which was canceled.
   */
  public void taskCanceled(
      final Aggregate loanRequest,
      final String taskId) {

    loanRequest
        .getTask(taskId)
        .ifPresent(Task::cancel);

  }

  /**
   * The id of the open user task "Call customer" of a loan request.
   *
   * @param loanRequestNumber The number of the loan request.
   * @return The id of the task.
   * @throws BcUnknownTaskException If the loan request has no open call.
   */
  @Transactional(readOnly = true)
  public String openCallCustomerTask(
      final String loanRequestNumber) {

    return loanRequests
        .findById(loanRequestNumber)
        .flatMap(loanRequest -> loanRequest
            .getTasks()
            .values()
            .stream()
            .filter(Task::isOpen)
            .filter(task -> task.holds(CallCustomerTaskData.class))
            .map(Task::getTaskId)
            .findFirst())
        .orElseThrow(() -> new BcUnknownTaskException(loanRequestNumber, "callCustomer"));

  }

  /**
   * What the form of "Call customer" shows.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param taskId            The id of the user task.
   * @param member            Whether the user may work on the task. Somebody else who worked on it reads it only.
   * @return The case data to read and the draft.
   * @throws BcUnknownTaskException If the loan request has no such task.
   */
  @Transactional(readOnly = true)
  public CallCustomerView callCustomerForm(
      final String loanRequestNumber,
      final String taskId,
      final boolean member) {

    final var loanRequest = loanRequestOf(loanRequestNumber, taskId);
    final var task = callTaskOf(loanRequest, taskId);
    final CallCustomerTaskData draft = task.getData();
    return new CallCustomerView(
        loanRequest.getLoanRequestNumber(),
        loanRequest.customerName(),
        loanRequest.getCustomerPhone(),
        loanRequest.getCustomerPreferredLanguage(),
        loanRequest.getAmount(),
        loanRequest.getTermMonths(),
        loanRequest.getPurpose(),
        loanRequest.getPromisedAnswerDate(),
        draft.attempts(),
        draft.creditCheckConsent(),
        draft.callAgainAt(),
        !member || !task.isOpen());

  }

  /**
   * Keeps the form of "Call customer" with the task. It changes the task only: the loan request
   * and the process know nothing about a draft.
   *
   * @param loanRequestNumber  The number of the loan request.
   * @param taskId             The id of the user task.
   * @param creditCheckConsent The state of the checkbox.
   * @param user               The user who saves.
   */
  public void saveCallCustomerDraft(
      final String loanRequestNumber,
      final String taskId,
      final boolean creditCheckConsent,
      final String user) {

    final var loanRequest = loanRequestOf(loanRequestNumber, taskId);
    final var task = openCallTask(loanRequest, taskId);
    final CallCustomerTaskData draft = task.getData();
    task.saveDraft(draft.consentGiven(creditCheckConsent));
    noteWorker(loanRequest, task, user);

  }

  /**
   * "Customer confirmed": the customer agrees to the credit check. The task is completed, the
   * consent is written to the loan request, and the process goes on.
   *
   * @param loanRequestNumber  The number of the loan request.
   * @param taskId             The id of the user task.
   * @param creditCheckConsent The state of the checkbox, which must be set.
   * @param user               The advisor who completes the task.
   * @throws LoanRequestRefusedException If the customer did not agree. The task stays open.
   */
  public void completeCallCustomer(
      final String loanRequestNumber,
      final String taskId,
      final boolean creditCheckConsent,
      final String user) {

    final var loanRequest = loanRequestOf(loanRequestNumber, taskId);
    final var task = openCallTask(loanRequest, taskId);
    if (!creditCheckConsent) {
      throw new LoanRequestRefusedException(List.of(new Problem(LoanRequestRules.CREDIT_CHECK_CONSENT, "MISSING")));
    }

    final CallCustomerTaskData form = task.getData();
    task.complete(form.consentGiven(true), user);
    loanRequest.setCreditCheckConsent(true);
    loanRequest.setLastActionBy(user);
    // The call activity "Check documents" follows, and its status is set from here on.
    loanRequest.setStatus(LoanRequestStatus.CHECKING_DOCUMENTS);
    workflow.caseChanged(loanRequest);
    workflow.completeUserTask(loanRequest, taskId);

    log.info("'{}' called the customer of loan request '{}', who agrees to the credit check", user,
        loanRequestNumber);

  }

  /**
   * "Not reached": the advisor called and did not reach the customer. The task stays open, the
   * attempt is counted and the task comes back on the next working day at 09:00. The attempt which
   * is the third one makes the bank write to the customer, once: the reference of the letter is
   * the same for every loan request, so the correspondence service sends it once, even if this
   * runs again.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param taskId            The id of the user task.
   * @param user              The advisor who called.
   * @return The attempts so far and the follow-up date.
   * @throws BcUnknownTaskException If the loan request has no such task.
   * @throws BcTaskNotOpenException If the task is done.
   */
  public CallAgainView customerNotReached(
      final String loanRequestNumber,
      final String taskId,
      final String user) {

    final var loanRequest = loanRequestOf(loanRequestNumber, taskId);
    final var task = openCallTask(loanRequest, taskId);
    final CallCustomerTaskData form = task.getData();
    final var followUp = CallAgainRules.followUpAfter(OffsetDateTime.now(clock), properties.payoutRunZone());

    final var attempted = form.notReached(followUp);
    task.saveDraft(attempted);
    loanRequest.setLastActionBy(user);
    if (attempted.attempts() == CallAgainRules.ATTEMPT_AFTER_WHICH_THE_CUSTOMER_GETS_A_LETTER) {
      askCustomerToCallUs(loanRequest);
    }
    workflow.taskChanged(loanRequest, taskId);

    log.info("'{}' did not reach the customer of loan request '{}', attempt {}, the task comes back at {}", user,
        loanRequestNumber, attempted.attempts(), followUp);

    return new CallAgainView(attempted.attempts(), followUp);

  }

  private void askCustomerToCallUs(
      final Aggregate loanRequest) {

    final var number = loanRequest.getLoanRequestNumber();
    final var letterId = correspondence.send(new Letter(
        number + "-PLEASE_CALL_US",
        Template.PLEASE_CALL_US,
        Recipient.customer(loanRequest.getCustomerNumber()),
        loanRequest.getCustomerPreferredLanguage(),
        Map.of("loanRequestNumber", number),
        List.of()));

    log.info("The customer of loan request '{}' was not reached three times and got the letter '{}'", number, letterId);

  }

  /**
   * "Request credit check": the loan request asks for a credit check, a case of its own, and
   * from now on it waits for the result. A second delivery of the task asks nothing: the credit
   * check exists already.
   *
   * @param loanRequest The loan request.
   */
  public void requestCreditCheck(
      final Aggregate loanRequest) {

    if (loanRequest.getCreditCheckNumber() != null) {
      log.info("Loan request '{}' asked for credit check '{}' before", loanRequest.getLoanRequestNumber(),
          loanRequest.getCreditCheckNumber());
      return;
    }

    final var creditCheckNumber = creditChecks.requested(new CreditCheckRequest(
        Asker.LOAN_REQUEST,
        loanRequest.getLoanRequestNumber(),
        new Inquiry.Person(
            loanRequest.getCustomerNumber(),
            loanRequest.getCustomerFirstName(),
            loanRequest.getCustomerLastName(),
            loanRequest.getCustomerDateOfBirth(),
            loanRequest.getCustomerStreet(),
            loanRequest.getCustomerPostalCode(),
            loanRequest.getCustomerCity(),
            loanRequest.getCustomerCountry()),
        loanRequest.getLastActionBy()));
    loanRequest.setCreditCheckNumber(creditCheckNumber);
    loanRequest.setStatus(LoanRequestStatus.CREDIT_CHECK);
    workflow.caseChanged(loanRequest);

    log.info("Loan request '{}' waits for credit check '{}'", loanRequest.getLoanRequestNumber(), creditCheckNumber);

  }

  /**
   * The decision table decided the risk class of the loan request. The aggregate keeps the
   * class, so the case list and the next steps can read it. A class the module does not know is
   * a fault of the table: the task fails and the incident shows it, instead of a loan which goes
   * on with a class nobody meant.
   *
   * @param loanRequest The loan request.
   * @param riskClass   The name of the class, as the decision table wrote it.
   */
  public void riskClassDecided(
      final Aggregate loanRequest,
      final String riskClass) {

    loanRequest.setRiskClass(RiskClass.valueOf(riskClass));
    workflow.caseChanged(loanRequest);

    log.info("Loan request '{}' with the score {} and {} EUR has the risk class {}",
        loanRequest.getLoanRequestNumber(), loanRequest.getScore(), loanRequest.getAmount(), riskClass);

  }

  /**
   * The process opened a user task "Check document". It becomes a row of its own next to the
   * loan request, for the document it is about. The tasks of a round are opened at the same
   * time, and each of them adds its own row.
   *
   * @param loanRequest      The loan request.
   * @param taskId           The id of the user task just created.
   * @param archiveReference The document the task is about.
   */
  public void checkDocumentOpened(
      final Aggregate loanRequest,
      final String taskId,
      final String archiveReference) {

    final var document = documentOf(loanRequest, archiveReference);
    loanRequest.addTask(Task.opened(taskId, CheckDocumentTaskData.empty(archiveReference, document.documentType())));

    log.info("Loan request '{}' waits for the back office to check the document '{}'",
        loanRequest.getLoanRequestNumber(), archiveReference);

  }

  /**
   * The documents of a loan request which wait for a clerk.
   *
   * @param loanRequestNumber The number of the loan request.
   * @return The open tasks, in no order. Empty if nothing is open.
   * @throws BcUnknownTaskException If there is no such loan request.
   */
  @Transactional(readOnly = true)
  public List<OpenCheckDocument> openCheckDocuments(
      final String loanRequestNumber) {

    final var loanRequest = loanRequests
        .findById(loanRequestNumber)
        .orElseThrow(() -> new BcUnknownTaskException(loanRequestNumber, "checkDocument"));
    return loanRequest
        .getTasks()
        .values()
        .stream()
        .filter(Task::isOpen)
        .filter(task -> task.holds(CheckDocumentTaskData.class))
        .map(task -> {
          final CheckDocumentTaskData form = task.getData();
          return new OpenCheckDocument(task.getTaskId(), form.documentType(), form.archiveReference());
        })
        .toList();

  }

  /**
   * What the form of "Check document" shows.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param taskId            The id of the user task.
   * @param member            Whether the user may work on the task. Somebody else who worked on it reads it only.
   * @return The case data to read and the draft.
   * @throws BcUnknownTaskException If the loan request has no such task.
   */
  @Transactional(readOnly = true)
  public CheckDocumentView checkDocumentForm(
      final String loanRequestNumber,
      final String taskId,
      final boolean member) {

    final var loanRequest = loanRequestOf(loanRequestNumber, taskId);
    final var task = checkTaskOf(loanRequest, taskId);
    final CheckDocumentTaskData draft = task.getData();
    return new CheckDocumentView(
        loanRequest.getLoanRequestNumber(),
        loanRequest.customerName(),
        draft.documentType(),
        draft.archiveReference(),
        loanRequest.getAmount(),
        draft.decision(),
        draft.reason(),
        draft.note(),
        !member || !task.isOpen());

  }

  /**
   * Keeps the form of "Check document" with the task. It changes the task only: the documents
   * and the process know nothing about a draft.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param taskId            The id of the user task.
   * @param entry             What the clerk entered so far.
   * @param user              The user who saves.
   */
  public void saveCheckDocumentDraft(
      final String loanRequestNumber,
      final String taskId,
      final CheckDocumentEntry entry,
      final String user) {

    final var loanRequest = loanRequestOf(loanRequestNumber, taskId);
    final var task = openCheckTask(loanRequest, taskId);
    final CheckDocumentTaskData draft = task.getData();
    task.saveDraft(draft.decided(entry.decision(), entry.reason(), entry.note()));
    noteWorker(loanRequest, task, user);

  }

  /**
   * The clerk accepts or rejects the document. The task is completed. The documents of the loan
   * request are written by the clerk who completes the last task of the round, and that
   * transaction also decides whether the documents are complete.
   *
   * <p>
   * The loan request is locked first. Clerks complete their tasks at the same time, and without
   * the lock none of them would see the others as done, so nobody would write the result.
   * </p>
   *
   * @param loanRequestNumber The number of the loan request.
   * @param taskId            The id of the user task.
   * @param entry             What the clerk entered.
   * @param user              The clerk who completes the task.
   * @throws LoanRequestRefusedException If the decision, the reason or the note is wrong. The task
   *                                     stays open then.
   */
  public void completeCheckDocument(
      final String loanRequestNumber,
      final String taskId,
      final CheckDocumentEntry entry,
      final String user) {

    final var loanRequest = loanRequests
        .lockedById(loanRequestNumber)
        .filter(found -> found
            .getTasks()
            .containsKey(taskId))
        .orElseThrow(() -> new BcUnknownTaskException(loanRequestNumber, taskId));
    final var task = openCheckTask(loanRequest, taskId);
    final var problems = CheckDocumentRules.problemsOf(entry);
    if (!problems.isEmpty()) {
      throw new LoanRequestRefusedException(problems);
    }

    final CheckDocumentTaskData draft = task.getData();
    // An accepted document needs no reason.
    final var reason = entry.decision() == CheckDecision.REJECT ? entry.reason() : null;
    task.complete(draft.decided(entry.decision(), reason, entry.note()), user);
    loanRequest.setLastActionBy(user);
    if (noCheckIsOpen(loanRequest)) {
      loanRequest.takeCheckResults(completedChecksOf(loanRequest));
    }
    workflow.completeUserTask(loanRequest, taskId);

    log.info("'{}' checked the document '{}' of loan request '{}': {}", user, draft.archiveReference(),
        loanRequestNumber, entry.decision());

  }

  private static boolean noCheckIsOpen(
      final Aggregate loanRequest) {

    return loanRequest
        .getTasks()
        .values()
        .stream()
        .noneMatch(task -> task.isOpen() && task.holds(CheckDocumentTaskData.class));

  }

  private static Map<String, CheckDocumentTaskData> completedChecksOf(
      final Aggregate loanRequest) {

    final var results = new HashMap<String, CheckDocumentTaskData>();
    loanRequest
        .getTasks()
        .values()
        .stream()
        .filter(task -> !task.isOpen() && !task.isCanceled())
        .filter(task -> task.holds(CheckDocumentTaskData.class))
        .forEach(task -> {
          final CheckDocumentTaskData result = task.getData();
          results.put(result.archiveReference(), result);
        });
    return results;

  }

  private static DocumentHandedIn documentOf(
      final Aggregate loanRequest,
      final String archiveReference) {

    return loanRequest
        .getDocuments()
        .stream()
        .filter(document -> document
            .archiveReference()
            .equals(archiveReference))
        .findFirst()
        .orElseThrow(() -> new IllegalStateException("The loan request '"
            + loanRequest.getLoanRequestNumber()
            + "' has no document '"
            + archiveReference
            + "'"));

  }

  /** A user who saved a draft may read the task for good, and the cockpit admits the user to the task. */
  private void noteWorker(
      final Aggregate loanRequest,
      final Task task,
      final String user) {

    if (task.recordWork(user)) {
      workflow.taskChanged(loanRequest, task.getTaskId());
    }

  }

  private static Task checkTaskOf(
      final Aggregate loanRequest,
      final String taskId) {

    final var task = loanRequest
        .getTask(taskId)
        .orElseThrow(() -> new BcUnknownTaskException(loanRequest.getLoanRequestNumber(), taskId));
    if (!task.holds(CheckDocumentTaskData.class)) {
      throw new BcUnknownTaskException(loanRequest.getLoanRequestNumber(), taskId);
    }
    return task;

  }

  private static Task openCheckTask(
      final Aggregate loanRequest,
      final String taskId) {

    final var task = checkTaskOf(loanRequest, taskId);
    if (!task.isOpen()) {
      throw new BcTaskNotOpenException(loanRequest.getLoanRequestNumber(), taskId);
    }
    return task;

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

  private static Task callTaskOf(
      final Aggregate loanRequest,
      final String taskId) {

    final var task = loanRequest
        .getTask(taskId)
        .orElseThrow(() -> new BcUnknownTaskException(loanRequest.getLoanRequestNumber(), taskId));
    if (!task.holds(CallCustomerTaskData.class)) {
      throw new BcUnknownTaskException(loanRequest.getLoanRequestNumber(), taskId);
    }
    return task;

  }

  private static Task openCallTask(
      final Aggregate loanRequest,
      final String taskId) {

    final var task = callTaskOf(loanRequest, taskId);
    if (!task.isOpen()) {
      throw new BcTaskNotOpenException(loanRequest.getLoanRequestNumber(), taskId);
    }
    return task;

  }

  private void takeOver(
      final Customer customer,
      final Aggregate loanRequest) {

    loanRequest.setCustomerNumber(customer.customerNumber());
    loanRequest.setCustomerFirstName(customer.firstName());
    loanRequest.setCustomerLastName(customer.lastName());
    loanRequest.setCustomerDateOfBirth(customer.dateOfBirth());
    loanRequest.setCustomerStreet(customer.address().street());
    loanRequest.setCustomerPostalCode(customer.address().postalCode());
    loanRequest.setCustomerCity(customer.address().city());
    loanRequest.setCustomerCountry(customer.address().country());
    loanRequest.setCustomerPhone(customer.phone());
    loanRequest.setCustomerEmail(customer.email());
    loanRequest.setCustomerPreferredLanguage(customer.preferredLanguage());
    loanRequest.setCustomerCurrentAccount(customer.currentAccounts().getFirst());
    // The advisor of the customer is the advisor of the case. This may be another person than
    // the one who requested the loan.
    loanRequest.setAdvisor(customer.advisor());

  }

  /**
   * The loan request is on its way to "Interest rates published", where it waits for the next
   * publication of treasury. Only the status is set here: the wait itself belongs to the process.
   *
   * @param loanRequest The loan request.
   */
  public void awaitInterestRates(
      final Aggregate loanRequest) {

    loanRequest.setStatus(LoanRequestStatus.WAITING_FOR_INTEREST_RATES);
    workflow.caseChanged(loanRequest);

    log.info("Loan request '{}' waits for the next publication of the interest rates",
        loanRequest.getLoanRequestNumber());

  }

  /**
   * A publication arrived: the offer takes the rate for the risk class and the term from the
   * latest publication and computes the monthly instalment.
   *
   * @param loanRequest The loan request, which has its risk class.
   * @throws IllegalStateException If there is no publication or it has no rate for the loan. A
   *                               loan request does not go on without a rate, so the process
   *                               stops here and somebody looks.
   */
  public void prepareLoanOffer(
      final Aggregate loanRequest) {

    final var publication = interestRates
        .latest()
        .orElseThrow(() -> new IllegalStateException("Loan request '"
            + loanRequest.getLoanRequestNumber()
            + "' goes on after a publication of the interest rates, but the bank has none"));
    final var ratePercent = publication
        .rateFor(loanRequest.getRiskClass(), loanRequest.getTermMonths())
        .orElseThrow(() -> new IllegalStateException("The publication '"
            + publication.getPublicationId()
            + "' has no rate for the risk class "
            + loanRequest.getRiskClass()
            + " and "
            + loanRequest.getTermMonths()
            + " months"));

    loanRequest.takeOffer(
        publication.getPublicationId(),
        ratePercent,
        Annuity.monthlyInstalment(loanRequest.getAmount(), ratePercent, loanRequest.getTermMonths()));

    log.info("Loan request '{}' is offered {} per month at {} % from the publication '{}'",
        loanRequest.getLoanRequestNumber(), loanRequest.getMonthlyInstalment(), ratePercent,
        publication.getPublicationId());

  }

  /**
   * The next number of a loan request, for example {@code LR-2026-000123}. The counter of the
   * year is locked until the end of the transaction, so two requests never get the same number.
   */
  private String nextLoanRequestNumber(
      final int year) {

    final var counter = counters
        .lockedFor(year)
        .orElseGet(() -> new LoanRequestCounter(year, 0));
    counter.setTaken(counter.getTaken() + 1);
    counters.saveAndFlush(counter);
    return String.format("LR-%d-%06d", year, counter.getTaken());

  }

}
