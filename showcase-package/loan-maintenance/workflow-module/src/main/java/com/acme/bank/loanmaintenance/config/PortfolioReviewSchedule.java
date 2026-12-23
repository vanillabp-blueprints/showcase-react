package com.acme.bank.loanmaintenance.config;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * When the timer start event "Review is due" fires. The model names this bean in the cycle of the
 * timer: {@code ${portfolioReviewSchedule.cron}}. The BPMS reads it when the model is deployed, so
 * the schedule is a property of the bank and not a literal of the model. No workflow aggregate
 * exists before the timer fires, so the bean reads configuration and nothing else.
 *
 * <p>
 * The bean has a name of its own. An expression cannot name a bean like {@code loan-maintenance_...}.
 * </p>
 */
@Component("portfolioReviewSchedule")
public class PortfolioReviewSchedule {

  @Autowired
  private LoanMaintenanceProperties properties;

  /**
   * The cron expression of the scheduled review.
   *
   * @return Six fields, for example {@code 0 0 6 1 * ?}.
   */
  public String getCron() {

    return properties.portfolioReviewCron();

  }

}
