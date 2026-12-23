package com.acme.bank.loanapproval;

import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;

/**
 * The rules about calling a customer again: when the task comes back, and after how many
 * attempts the bank writes to the customer.
 */
final class CallAgainRules {

  /** The hour of the day the task comes back. */
  static final LocalTime FOLLOW_UP_TIME = LocalTime.of(9, 0);

  /** The attempt which did not reach the customer after which the letter is sent, once. */
  static final int ATTEMPT_AFTER_WHICH_THE_CUSTOMER_GETS_A_LETTER = 3;

  private CallAgainRules() {
  }

  /**
   * The follow-up date: the next working day, Monday to Friday, at 09:00 in the time of the bank.
   *
   * @param now  The moment the advisor did not reach the customer.
   * @param zone The time of the bank.
   * @return The moment the task comes back.
   */
  static OffsetDateTime followUpAfter(
      final OffsetDateTime now,
      final ZoneId zone) {

    var day = now
        .atZoneSameInstant(zone)
        .toLocalDate()
        .plusDays(1);
    while (switch (day.getDayOfWeek()) {
      case SATURDAY, SUNDAY -> true;
      default -> false;
    }) {
      day = day.plusDays(1);
    }
    return day
        .atTime(FOLLOW_UP_TIME)
        .atZone(zone)
        .toOffsetDateTime();

  }

}
