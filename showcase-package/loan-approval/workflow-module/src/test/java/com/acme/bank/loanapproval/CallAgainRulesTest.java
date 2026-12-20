package com.acme.bank.loanapproval;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.OffsetDateTime;
import java.time.ZoneId;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("The follow-up date of a call which did not reach the customer")
class CallAgainRulesTest {

  private static final ZoneId VIENNA = ZoneId.of("Europe/Vienna");

  private static OffsetDateTime followUpAfter(
      final String moment) {

    return CallAgainRules.followUpAfter(OffsetDateTime.parse(moment), VIENNA);

  }

  @Test
  @DisplayName("AC-04 from Monday to Thursday it is the next day at 09:00")
  void weekdayGivesTheNextDay() {

    assertThat(followUpAfter("2026-11-23T14:30:00+01:00")).isEqualTo("2026-11-24T09:00:00+01:00");
    assertThat(followUpAfter("2026-11-26T08:00:00+01:00")).isEqualTo("2026-11-27T09:00:00+01:00");

  }

  @Test
  @DisplayName("AC-04 on Friday, Saturday and Sunday it is Monday at 09:00")
  void weekendGivesMonday() {

    assertThat(followUpAfter("2026-11-27T17:00:00+01:00")).isEqualTo("2026-11-30T09:00:00+01:00");
    assertThat(followUpAfter("2026-11-28T10:00:00+01:00")).isEqualTo("2026-11-30T09:00:00+01:00");
    assertThat(followUpAfter("2026-11-29T23:59:00+01:00")).isEqualTo("2026-11-30T09:00:00+01:00");

  }

  @Test
  @DisplayName("AC-04 the day is the day in the time of the bank, not in the offset of the moment")
  void dayCountsInTheTimeOfTheBank() {

    // 23:30 in Vienna on Thursday is 22:30 UTC: the next day is still Friday.
    assertThat(followUpAfter("2026-11-26T22:30:00Z")).isEqualTo("2026-11-27T09:00:00+01:00");
    // 00:30 in Vienna on Saturday is 23:30 UTC on Friday: the next working day is Monday.
    assertThat(followUpAfter("2026-11-27T23:30:00Z")).isEqualTo("2026-11-30T09:00:00+01:00");

  }

  @Test
  @DisplayName("AC-04 summer time moves the offset, not the hour")
  void summerTimeKeepsNineOClock() {

    assertThat(followUpAfter("2026-03-27T12:00:00+01:00")).isEqualTo("2026-03-30T09:00:00+02:00");

  }

}
