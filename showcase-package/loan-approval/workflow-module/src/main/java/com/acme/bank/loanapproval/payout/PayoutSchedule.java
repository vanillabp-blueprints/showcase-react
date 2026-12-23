package com.acme.bank.loanapproval.payout;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneId;

import org.springframework.scheduling.support.CronExpression;

import com.acme.bank.loanapproval.config.LoanApprovalProperties;

/**
 * When a signed loan may be paid out: the withdrawal period counts from the signing, and the loan
 * goes out with the next payout run after it. The durations and the run come from the properties
 * of the bank.
 */
public final class PayoutSchedule {

  /** From this amount on the withdrawal period is the longer one. */
  private static final BigDecimal LARGE_LOAN_FROM = new BigDecimal("10000.00");

  private final Duration withdrawalPeriod;

  private final Duration largeLoanWithdrawalPeriod;

  private final CronExpression payoutRun;

  private final ZoneId zone;

  private PayoutSchedule(
      final LoanApprovalProperties properties) {

    this.withdrawalPeriod = properties.withdrawalPeriod();
    this.largeLoanWithdrawalPeriod = properties.largeLoanWithdrawalPeriod();
    this.payoutRun = CronExpression.parse(properties.payoutRunCron());
    this.zone = properties.payoutRunZone();

  }

  /**
   * The schedule of the properties.
   *
   * @param properties The durations and the cron of the bank.
   * @return The schedule.
   */
  public static PayoutSchedule of(
      final LoanApprovalProperties properties) {

    return new PayoutSchedule(properties);

  }

  /**
   * The moment the withdrawal period of a loan is over. A loan without an amount counts as small:
   * a value which is missing leads to the path which commits to nothing more.
   *
   * @param signedAt When the customer signed.
   * @param amount   The amount in EUR.
   * @return The moment the customer cannot withdraw any more by the period.
   */
  public OffsetDateTime withdrawalPeriodEnds(
      final OffsetDateTime signedAt,
      final BigDecimal amount) {

    final var large = (amount != null) && (amount.compareTo(LARGE_LOAN_FROM) >= 0);
    return signedAt.plus(large
        ? largeLoanWithdrawalPeriod
        : withdrawalPeriod);

  }

  /**
   * The next payout run after a moment. A run at exactly this moment is not the next one.
   *
   * @param after The moment, for example now.
   * @return The moment of the next run.
   */
  public OffsetDateTime nextPayoutRun(
      final OffsetDateTime after) {

    final var next = payoutRun.next(after.atZoneSameInstant(zone));
    if (next == null) {
      throw new IllegalStateException("The cron of the payout run has no run after " + after);
    }
    return next.toOffsetDateTime();

  }

}
