package com.acme.bank.loanmaintenance;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.loanmaintenance.model.Aggregate;

import io.vanillabp.spi.cockpit.BusinessCockpitService;
import io.vanillabp.spi.process.ProcessService;

/**
 * Outgoing half of the contact with the BPMS: the application tells the process what happened.
 * The only class which holds the {@code ProcessService}.
 *
 * @see <a href="https://github.com/vanillabp/spi-for-java/wiki/Wiring-a-process">Wire up a
 *      process</a>
 */
@Component
@Transactional
public class Workflow {

  /** The message which starts a requested review. The start event of the model has this name. */
  static final String PORTFOLIO_REVIEW_REQUESTED = "Portfolio review requested";

  /** The message the run of "Review loan" for one loan waits for. The catch event of the model has this name. */
  static final String CREDIT_CHECK_FINISHED = "Credit check finished";

  @Autowired
  private ProcessService<Aggregate> bpms;

  @Autowired
  private BusinessCockpitService<Aggregate> businessCockpit;

  /**
   * A risk manager asked for a review. VanillaBP saves the aggregate and starts the process by its
   * message start event in the same transaction, so a review without its aggregate cannot happen.
   *
   * @param review The new review.
   */
  void requested(
      final Aggregate review) {

    bpms.startWorkflowByMessage(review, PORTFOLIO_REVIEW_REQUESTED);

  }

  /**
   * The case changed without the process doing anything the cockpit notices. The cockpit reports a
   * case when it starts and when it ends. Whatever changes in between has to be told, or the case
   * list keeps the old values.
   *
   * @param review The review.
   */
  void caseChanged(
      final Aggregate review) {

    businessCockpit.aggregateChanged(review);

  }

  /**
   * A user task changed without the process doing anything the cockpit notices, for example a user
   * who is admitted to read it. The cockpit asks the details provider of the task again. The report
   * is sent after the transaction has been committed.
   *
   * @param review The review.
   * @param taskId The id of the user task.
   */
  void taskChanged(
      final Aggregate review,
      final String taskId) {

    businessCockpit.aggregateChanged(review, taskId);

  }

  /**
   * The credit check of a loan reported its score, and the row of the loan holds it. The loans of a
   * review are reviewed at the same time, so every run of the section waits for the same message and
   * the loan account number is the correlation id which tells them apart.
   *
   * @param review            The review which waits for the credit checks.
   * @param loanAccountNumber The loan whose credit check finished.
   */
  void creditCheckFinished(
      final Aggregate review,
      final String loanAccountNumber) {

    bpms.correlateMessage(review, CREDIT_CHECK_FINISHED, loanAccountNumber);

  }

  /**
   * The risk analyst completed the user task "Assess loan at risk", and the row of the loan holds the
   * decision. The run of the section for this loan goes on.
   *
   * @param review The review.
   * @param taskId The id of the user task.
   */
  void completeUserTask(
      final Aggregate review,
      final String taskId) {

    bpms.completeUserTask(review, taskId);

  }

}
