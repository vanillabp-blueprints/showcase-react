package com.acme.bank.loanapproval.payout;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneId;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.acme.bank.loanapproval.config.LoanApprovalProperties;

@DisplayName("The withdrawal period and the payout run of the bank's own defaults")
class PayoutScheduleTest {

  private static final LoanApprovalProperties DEFAULTS = new LoanApprovalProperties(null, null, null, null, null,
      null, null, null, null, null, null, null, null, null, null, null);

  private final PayoutSchedule schedule = PayoutSchedule.of(DEFAULTS);

  private static OffsetDateTime vienna(
      final String isoLocalDateTime) {

    return java.time.LocalDateTime
        .parse(isoLocalDateTime)
        .atZone(ZoneId.of("Europe/Vienna"))
        .toOffsetDateTime();

  }

  @Test
  @DisplayName("AC-35 a loan of 9,999.99 EUR signed on a day D is out of the withdrawal period after D + 14 days")
  void aLoanBelowTenThousandHasFourteenDays() {

    final var signed = vienna("2026-12-01T10:15:00");

    assertThat(schedule.withdrawalPeriodEnds(signed, new BigDecimal("9999.99"))).isEqualTo(vienna("2026-12-15T10:15:00"));

  }

  @Test
  @DisplayName("AC-35 a loan of 10,000.00 EUR signed on a day D is out of the withdrawal period after D + 28 days")
  void aLoanOfTenThousandHasTwentyEightDays() {

    final var signed = vienna("2026-12-01T10:15:00");

    assertThat(schedule.withdrawalPeriodEnds(signed, new BigDecimal("10000.00"))).isEqualTo(vienna("2026-12-29T10:15:00"));
    assertThat(schedule.withdrawalPeriodEnds(signed, new BigDecimal("250000.00"))).isEqualTo(vienna("2026-12-29T10:15:00"));

  }

  @Test
  @DisplayName("AC-35 a loan without an amount counts as small: the shortest wait commits to nothing more")
  void aLoanWithoutAnAmountIsSmall() {

    assertThat(schedule.withdrawalPeriodEnds(vienna("2026-12-01T10:15:00"), null)).isEqualTo(vienna("2026-12-15T10:15:00"));

  }

  @Test
  @DisplayName("AC-36 the payout run is every working day at 16:00, Vienna time: before 16:00 it is today")
  void beforeFourOnAWorkingDayItIsToday() {

    assertThat(schedule.nextPayoutRun(vienna("2026-12-16T15:59:59"))).isEqualTo(vienna("2026-12-16T16:00:00"));
    assertThat(schedule.nextPayoutRun(vienna("2026-12-16T02:00:00"))).isEqualTo(vienna("2026-12-16T16:00:00"));

  }

  @Test
  @DisplayName("AC-36 at 16:00 or later the next payout run is the next working day, and a Friday evening waits for Monday")
  void afterFourItIsTheNextWorkingDay() {

    assertThat(schedule.nextPayoutRun(vienna("2026-12-16T16:00:00"))).isEqualTo(vienna("2026-12-17T16:00:00"));
    assertThat(schedule.nextPayoutRun(vienna("2026-12-18T16:30:00"))).isEqualTo(vienna("2026-12-21T16:00:00"));
    assertThat(schedule.nextPayoutRun(vienna("2026-12-19T09:00:00"))).as("Saturday").isEqualTo(vienna("2026-12-21T16:00:00"));
    assertThat(schedule.nextPayoutRun(vienna("2026-12-20T23:00:00"))).as("Sunday").isEqualTo(vienna("2026-12-21T16:00:00"));

  }

  @Test
  @DisplayName("AC-36 the payout run is the time of Vienna, summer and winter alike")
  void theRunKeepsTheWallClockOfVienna() {

    final var summer = schedule.nextPayoutRun(vienna("2026-07-15T10:00:00"));
    final var winter = schedule.nextPayoutRun(vienna("2026-12-16T10:00:00"));

    assertThat(summer.atZoneSameInstant(ZoneId.of("Europe/Vienna")).getHour()).isEqualTo(16);
    assertThat(winter.atZoneSameInstant(ZoneId.of("Europe/Vienna")).getHour()).isEqualTo(16);
    assertThat(summer.getOffset()).isNotEqualTo(winter.getOffset());

  }

  @Test
  @DisplayName("AC-36 a demo or a test sets the durations in seconds and the run by a cron of its own")
  void thePropertiesChangeEverything() {

    final var seconds = PayoutSchedule.of(new LoanApprovalProperties(null, null, null, null, null,
        Duration.ofSeconds(3), Duration.ofSeconds(9), null, null, null, null, "*/5 * * * * *", ZoneId.of("UTC"), null, null, null));
    final var signed = OffsetDateTime.parse("2026-12-01T10:00:01Z");

    assertThat(seconds.withdrawalPeriodEnds(signed, new BigDecimal("9999.99"))).isEqualTo(signed.plusSeconds(3));
    assertThat(seconds.withdrawalPeriodEnds(signed, new BigDecimal("10000.00"))).isEqualTo(signed.plusSeconds(9));
    assertThat(seconds.nextPayoutRun(signed)).isEqualTo(OffsetDateTime.parse("2026-12-01T10:00:05Z"));

  }

  @Test
  @DisplayName("AC-36 a cron which is no cron stops the start instead of the first payout")
  void aWrongCronIsRefusedAtOnce() {

    assertThatThrownBy(() -> new LoanApprovalProperties(null, null, null, null, null, null, null, null, null, null, null, "every day", null, null, null, null))
        .isInstanceOf(IllegalArgumentException.class);

  }

}
