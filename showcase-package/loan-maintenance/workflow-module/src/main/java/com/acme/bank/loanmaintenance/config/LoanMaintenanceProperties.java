package com.acme.bank.loanmaintenance.config;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.scheduling.support.CronExpression;

/**
 * The rules of the module which the bank changes from time to time, and which a demo or a test runs
 * in seconds. A review which has started keeps the schedule it started with.
 *
 * @param portfolioReviewCron When the scheduled portfolio review starts: a cron expression with six
 *                            fields and {@code ?} for the day of the week. The default is the first
 *                            day of every month at 06:00. The BPMS counts in its own time zone, which
 *                            is the time zone of the application: it runs in the time of Vienna.
 * @param assessLoanAtRiskWithin How long after the task opened the risk team has to assess a loan at
 *                            risk. The unit is a day, the default 5 days.
 */
@ConfigurationProperties("loan-maintenance")
public record LoanMaintenanceProperties(
    String portfolioReviewCron,
    Duration assessLoanAtRiskWithin) {

  public LoanMaintenanceProperties {

    if (portfolioReviewCron == null) {
      portfolioReviewCron = "0 0 6 1 * ?";
    }
    if (assessLoanAtRiskWithin == null) {
      assessLoanAtRiskWithin = Duration.ofDays(5);
    }
    // A cron which is no cron stops the start. It must not wait for the first of the month.
    CronExpression.parse(portfolioReviewCron);

  }

}
