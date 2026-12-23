package com.acme.bank.loanapproval.overdraft;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import io.vanillabp.spi.cockpit.BusinessCockpitService;
import io.vanillabp.spi.process.ProcessService;

/**
 * Outgoing half of the contact of the overdraft request with the BPMS: the application tells the
 * process what happened. The only class of the overdraft request which holds the
 * {@code ProcessService}.
 *
 * @see <a href="https://github.com/vanillabp/spi-for-java/wiki/Wiring-a-process">Wire up a
 *      process</a>
 */
@Component
@Transactional
public class OverdraftWorkflow {

  /** The message the credit check sends when it has the score. The catch event of the model has this name. */
  private static final String CREDIT_CHECK_FINISHED = "Credit check finished";

  @Autowired
  private ProcessService<OverdraftRequest> bpms;

  @Autowired
  private BusinessCockpitService<OverdraftRequest> businessCockpit;

  /**
   * An overdraft was requested. VanillaBP saves the aggregate and starts the process in the same
   * transaction, so a case without its aggregate cannot happen.
   *
   * @param overdraftRequest The new overdraft request.
   */
  void requested(
      final OverdraftRequest overdraftRequest) {

    bpms.startWorkflow(overdraftRequest);

  }

  /**
   * The credit check reported its result, and the aggregate holds the score. The overdraft request
   * waits at "Credit check finished" and goes on.
   *
   * @param overdraftRequest The overdraft request which waits for the credit check.
   */
  void creditCheckFinished(
      final OverdraftRequest overdraftRequest) {

    bpms.correlateMessage(overdraftRequest, CREDIT_CHECK_FINISHED);

  }

  /**
   * The case changed without the process doing anything the cockpit notices. The cockpit reports a
   * case when it starts and when it ends. Whatever changes in between has to be told, or the case
   * list keeps the old values.
   *
   * @param overdraftRequest The overdraft request.
   */
  void caseChanged(
      final OverdraftRequest overdraftRequest) {

    businessCockpit.aggregateChanged(overdraftRequest);

  }

}
