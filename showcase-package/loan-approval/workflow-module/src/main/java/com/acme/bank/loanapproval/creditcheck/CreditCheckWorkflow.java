package com.acme.bank.loanapproval.creditcheck;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import io.vanillabp.spi.cockpit.BusinessCockpitService;
import io.vanillabp.spi.process.ProcessService;

/**
 * Outgoing half of the contact of the credit check with the BPMS: the application tells the
 * process what happened. The only class of the credit check which holds the
 * {@code ProcessService}.
 *
 * @see <a href="https://github.com/vanillabp/spi-for-java/wiki/Wiring-a-process">Wire up a
 *      process</a>
 */
@Component
@Transactional
public class CreditCheckWorkflow {

  /** The message which starts a credit check. The start event of the model has this name. */
  static final String CREDIT_CHECK_REQUESTED = "Credit check requested";

  /** The message which tells the waiting credit check that the agency answered. */
  static final String AGENCY_ANSWER_RECEIVED = "Agency answer received";

  @Autowired
  private ProcessService<CreditCheck> bpms;

  @Autowired
  private BusinessCockpitService<CreditCheck> businessCockpit;

  /**
   * Another case asked for a credit check. VanillaBP saves the aggregate and starts the process by
   * its message start event in the same transaction, so a credit check without its aggregate
   * cannot happen.
   *
   * @param creditCheck The new credit check.
   */
  void requested(
      final CreditCheck creditCheck) {

    bpms.startWorkflowByMessage(creditCheck, CREDIT_CHECK_REQUESTED);

  }

  /**
   * The agency answered, and the aggregate holds the score. The waiting credit check goes on.
   *
   * @param creditCheck The credit check which waits for the agency.
   */
  void agencyAnswered(
      final CreditCheck creditCheck) {

    bpms.correlateMessage(creditCheck, AGENCY_ANSWER_RECEIVED);

  }

  /**
   * The risk analyst rated the customer, so the user task "Rate customer manually" is completed
   * and the process goes on. The aggregate already holds the result of the task.
   *
   * @param creditCheck The credit check.
   * @param taskId      The id of the user task.
   */
  void completeUserTask(
      final CreditCheck creditCheck,
      final String taskId) {

    bpms.completeUserTask(creditCheck, taskId);

  }

  /**
   * The case changed, for example its status. The cockpit reports a case when it starts and when
   * it ends. Whatever changes in between has to be told, or the case list keeps the old status.
   *
   * @param creditCheck The credit check.
   */
  void caseChanged(
      final CreditCheck creditCheck) {

    businessCockpit.aggregateChanged(creditCheck);

  }

  /**
   * A user task changed without the process doing anything the cockpit notices, for example a user
   * who is admitted to read it. The cockpit asks the details provider of the task again. The report
   * is sent after the transaction has been committed.
   *
   * @param creditCheck The credit check.
   * @param taskId      The id of the user task.
   */
  void taskChanged(
      final CreditCheck creditCheck,
      final String taskId) {

    businessCockpit.aggregateChanged(creditCheck, taskId);

  }

}
