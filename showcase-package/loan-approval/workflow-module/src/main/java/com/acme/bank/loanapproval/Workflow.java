package com.acme.bank.loanapproval;

import java.io.InputStream;
import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.loanapproval.model.Aggregate;

import io.vanillabp.spi.cockpit.BusinessCockpitService;
import io.vanillabp.spi.process.ProcessDefinition;
import io.vanillabp.spi.process.ProcessService;
import io.vanillabp.spi.process.WorkflowHistory;

/**
 * Outgoing half of the contact with the BPMS: the application tells the process what happened.
 * The only class which holds the {@code ProcessService}. The business steps add their methods
 * here. It also tells the Business Cockpit when the case changed without the process doing
 * anything the cockpit notices, for example a new status.
 *
 * @see <a href="https://github.com/vanillabp/spi-for-java/wiki/Wiring-a-process">Wire up a
 *      process</a>
 */
@Component
@Transactional
public class Workflow {

  /** The message the credit check sends when it has the score. The catch event of the model has this name. */
  private static final String CREDIT_CHECK_FINISHED = "Credit check finished";

  /** The message the e-signature service's report sends when the customer signed. The catch event of the model has this name. */
  private static final String CONTRACT_SIGNED = "Contract signed";

  /** The message the e-signature service's report sends when the customer declined. The catch event of the model has this name. */
  private static final String CONTRACT_DECLINED = "Contract declined";

  /** The message a partner bank's answer sends. The receive task "Wait for partner answer" of the model has this name. */
  private static final String PARTNER_ANSWERED = "Partner answered";

  /** The message a team lead's change of the advisor sends. The boundary event of "Call customer" has this name. */
  private static final String ADVISOR_CHANGED = "Advisor changed";

  /** The message the registration of new documents sends. The catch event of the model has this name. */
  private static final String MISSING_DOCUMENTS_RECEIVED = "Missing documents received";

  /** The message the withdrawal sends. The start event of the event subprocess "Withdraw loan request" has this name. */
  private static final String WITHDRAWAL_REQUESTED = "Withdrawal requested";

  /** The signal treasury's publication sends. The catch event of the model has this name. */
  private static final String INTEREST_RATES_PUBLISHED = "Interest rates published";

  @Autowired
  private ProcessService<Aggregate> bpms;

  @Autowired
  private BusinessCockpitService<Aggregate> businessCockpit;

  /**
   * A loan was requested. VanillaBP saves the aggregate and starts the process in the same
   * transaction, so a case without its aggregate cannot happen.
   *
   * @param loanRequest The new loan request.
   */
  public void loanRequested(
      final Aggregate loanRequest) {

    bpms.startWorkflow(loanRequest);

  }

  /**
   * The advisor confirmed the call, so the user task "Call customer" is completed and the
   * process goes on. The aggregate already holds the result of the task.
   *
   * @param loanRequest The loan request.
   * @param taskId      The id of the user task.
   */
  public void completeUserTask(
      final Aggregate loanRequest,
      final String taskId) {

    bpms.completeUserTask(loanRequest, taskId);

  }

  /**
   * The credit check reported its result, and the aggregate holds the score. The loan request
   * waits at "Credit check finished" and goes on.
   *
   * @param loanRequest The loan request which waits for the credit check.
   */
  public void creditCheckFinished(
      final Aggregate loanRequest) {

    bpms.correlateMessage(loanRequest, CREDIT_CHECK_FINISHED);

  }

  /**
   * A partner bank answered, and its row of the loan request holds the answer. The partner banks
   * are asked at the same time, so every run of "Get partner offer" waits for the same message and
   * the partner bank is the correlation id which tells them apart.
   *
   * @param loanRequest   The loan request which waits for the partner banks.
   * @param partnerBankId The partner bank which answered, for example {@code PB-NORTH}.
   */
  public void partnerAnswered(
      final Aggregate loanRequest,
      final String partnerBankId) {

    bpms.correlateMessage(loanRequest, PARTNER_ANSWERED, partnerBankId);

  }

  /**
   * Treasury published the interest rates. The signal goes to every loan request of this module
   * which waits at "Interest rates published", and to nobody else. It carries nothing, so the
   * publication has to be stored before this is called, and a loan request reads it from there.
   */
  public void interestRatesPublished() {

    bpms.sendSignal(INTEREST_RATES_PUBLISHED);

  }

  /**
   * The customer signed the contract, and the aggregate holds the signing date. The loan request
   * waits at "Customer's answer?" and goes on.
   *
   * @param loanRequest The loan request which waits for the customer's answer.
   */
  public void contractSigned(
      final Aggregate loanRequest) {

    bpms.correlateMessage(loanRequest, CONTRACT_SIGNED);

  }

  /**
   * The customer declined to sign the contract. The loan request waits at "Customer's answer?" and
   * ends. Only call this while it waits there: a message nobody waits for is an error of the BPMS.
   *
   * @param loanRequest The loan request which waits for the customer's answer.
   */
  public void contractDeclined(
      final Aggregate loanRequest) {

    bpms.correlateMessage(loanRequest, CONTRACT_DECLINED);

  }

  /**
   * A team lead handed the case to another advisor, and the aggregate holds the new advisor. The
   * open user task "Call customer" ends and a new one opens, which belongs to the new advisor.
   * Only call this while that task is open: a message nobody waits for is an error of the BPMS.
   *
   * @param loanRequest The loan request.
   */
  public void advisorChanged(
      final Aggregate loanRequest) {

    bpms.correlateMessage(loanRequest, ADVISOR_CHANGED);

  }

  /**
   * Somebody registered the missing documents, and the aggregate holds them. The loan request waits
   * at "Documents back in time?" and goes back to the document check. Only call this while it
   * waits there: a message nobody waits for is an error of the BPMS.
   *
   * @param loanRequest The loan request which waits for the documents.
   */
  public void missingDocumentsReceived(
      final Aggregate loanRequest) {

    bpms.correlateMessage(loanRequest, MISSING_DOCUMENTS_RECEIVED);

  }

  /**
   * Somebody withdrew the loan request for the customer, and the aggregate holds the reason and who
   * withdrew. The event subprocess "Withdraw loan request" interrupts whatever the case was doing.
   * It works at every step before the payout, so call it only for a case which is still open: a
   * message nobody waits for is an error of the BPMS.
   *
   * @param loanRequest The loan request.
   */
  public void withdrawalRequested(
      final Aggregate loanRequest) {

    bpms.correlateMessage(loanRequest, WITHDRAWAL_REQUESTED);

  }

  /**
   * The case changed, for example its status. The cockpit reports a case when it starts and when
   * it ends. Whatever changes in between has to be told, or the case list keeps the old status.
   * The report is sent after the transaction has been committed.
   *
   * @param loanRequest The loan request.
   */
  public void caseChanged(
      final Aggregate loanRequest) {

    businessCockpit.aggregateChanged(loanRequest);

  }

  /**
   * A user task changed without the process doing anything the cockpit notices, for example its
   * follow-up date and its title. The cockpit asks the details provider of the task again.
   * The report is sent after the transaction has been committed.
   *
   * @param loanRequest The loan request.
   * @param taskId      The id of the user task.
   */
  public void taskChanged(
      final Aggregate loanRequest,
      final String taskId) {

    businessCockpit.aggregateChanged(loanRequest, taskId);

  }

  /**
   * The process models the case uses: the one it runs on, and those its call activities call. A
   * viewer needs the id of a model before it can ask for its diagram.
   *
   * @param loanRequest    The loan request.
   * @param historyContext The context of a call activity, or {@code null} for the case itself.
   * @return The models, the one the case runs on first.
   */
  public List<ProcessDefinition> processDefinitions(
      final Aggregate loanRequest,
      final String historyContext) {

    return bpms.getProcessDefinitions(loanRequest, historyContext);

  }

  /**
   * The BPMN XML of a model, which a viewer draws. The id of the model is a string nobody parses:
   * it is handed back as it was reported.
   *
   * @param processDefinitionId The id of a model, as reported.
   * @return The BPMN XML.
   */
  public InputStream bpmnXml(
      final String processDefinitionId) {

    return bpms.getBpmnXml(processDefinitionId);

  }

  /**
   * What the case went through, as the process engine recorded it: the steps with their start and
   * end time. A viewer marks the diagram by it. The application decides nothing by it, because the
   * history of a remote engine lags behind.
   *
   * @param loanRequest    The loan request.
   * @param historyContext The context of a call activity, or {@code null} for the case itself.
   * @return The history.
   */
  public WorkflowHistory history(
      final Aggregate loanRequest,
      final String historyContext) {

    return bpms.getWorkflowHistory(loanRequest, historyContext);

  }

}
