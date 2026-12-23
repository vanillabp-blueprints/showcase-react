package com.acme.bank.loanapproval.config;

import java.time.Duration;
import java.time.ZoneId;
import java.util.List;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.scheduling.support.CronExpression;

/**
 * The durations of the business rules. The bank changes them from time to time, and a demo or a
 * test runs them in seconds, so none of them is written into the code. A loan request which has
 * started keeps the value it started with.
 *
 * @param promisedAnswer     How long after the request the bank promises an answer. The unit is a day.
 * @param callCustomerWithin How long after the request the advisor has to call the customer. The
 *                           unit is a day.
 * @param checkDocumentWithin How long after the task opened a clerk has to check a document. The
 *                           unit is a day.
 * @param checkContractWithin How long after the task opened a clerk has to check the signed contract.
 *                           The unit is a day.
 * @param offerValidFor      How long after the contract was sent the customer can sign. The envelope
 *                           of the e-signature service expires then, and the timer "14 days" of the
 *                           model fires. The unit is a day.
 * @param withdrawalPeriod   How long after the signing the customer may still withdraw, before the
 *                           loan waits for the payout run. The timer "Withdrawal period over" fires
 *                           then. The unit is a day.
 * @param largeLoanWithdrawalPeriod The same for a large loan, 10,000.00 EUR or more. The unit is a day.
 * @param missingDocumentsWithin How long after the letter which asks for missing documents the customer
 *                           can hand them in. The timer "14 days" fires then and the case closes as
 *                           incomplete. The unit is a day.
 * @param agencyAnswerWithin How long after the credit agency was asked it may take to answer. The timer
 *                           "2 days" of the credit check fires then, and the risk team rates the customer
 *                           manually. The unit is a day.
 * @param rateManuallyWithin How long after the task opened the risk team has to rate the customer
 *                           manually. The unit is a day.
 * @param assessRiskWithin   How long after the task opened the risk team has to assess the risk of a
 *                           loan request. The unit is a day.
 * @param activePartnerBanks The partner banks which are asked for a share of a very large loan, in the
 *                           order which also settles a tie between two offers. The default is all three
 *                           partner banks of the bank. A partner bank which is not listed is set inactive.
 * @param partnerReminderAfter How long after a partner bank was asked, if it has not answered, it gets its
 *                           one reminder. The timer "2 days" of the model fires then. The unit is a day.
 * @param partnerAnswerWithin How long after a partner bank was asked it may take to answer. The timer
 *                           "3 days" of the model fires then, the answer is recorded as missing, and a
 *                           later answer is refused. The unit is a day.
 * @param payoutRunCron      When the payout runs: a cron expression of Spring with six fields. The
 *                           default is every working day at 16:00.
 * @param payoutRunZone      The time zone of the bank's business day. The cron counts in it, and so does
 *                           the follow-up date of a call which did not reach the customer. The default is
 *                           the time of Vienna.
 */
@ConfigurationProperties("loan-approval")
public record LoanApprovalProperties(
    Duration promisedAnswer,
    Duration callCustomerWithin,
    Duration checkDocumentWithin,
    Duration checkContractWithin,
    Duration offerValidFor,
    Duration withdrawalPeriod,
    Duration largeLoanWithdrawalPeriod,
    Duration missingDocumentsWithin,
    Duration agencyAnswerWithin,
    Duration rateManuallyWithin,
    Duration assessRiskWithin,
    String payoutRunCron,
    ZoneId payoutRunZone,
    List<String> activePartnerBanks,
    Duration partnerReminderAfter,
    Duration partnerAnswerWithin) {

  public LoanApprovalProperties {

    if (promisedAnswer == null) {
      promisedAnswer = Duration.ofDays(5);
    }
    if (callCustomerWithin == null) {
      callCustomerWithin = Duration.ofDays(1);
    }
    if (checkDocumentWithin == null) {
      checkDocumentWithin = Duration.ofDays(2);
    }
    if (checkContractWithin == null) {
      checkContractWithin = Duration.ofDays(2);
    }
    if (offerValidFor == null) {
      offerValidFor = Duration.ofDays(14);
    }
    if (withdrawalPeriod == null) {
      withdrawalPeriod = Duration.ofDays(14);
    }
    if (largeLoanWithdrawalPeriod == null) {
      largeLoanWithdrawalPeriod = Duration.ofDays(28);
    }
    if (missingDocumentsWithin == null) {
      missingDocumentsWithin = Duration.ofDays(14);
    }
    if (agencyAnswerWithin == null) {
      agencyAnswerWithin = Duration.ofDays(2);
    }
    if (rateManuallyWithin == null) {
      rateManuallyWithin = Duration.ofDays(1);
    }
    if (assessRiskWithin == null) {
      assessRiskWithin = Duration.ofDays(2);
    }
    if (payoutRunCron == null) {
      payoutRunCron = "0 0 16 * * MON-FRI";
    }
    if (payoutRunZone == null) {
      payoutRunZone = ZoneId.of("Europe/Vienna");
    }
    if (activePartnerBanks == null) {
      activePartnerBanks = List.of("PB-NORTH", "PB-SOUTH", "PB-EAST");
    }
    activePartnerBanks = List.copyOf(activePartnerBanks);
    if (partnerReminderAfter == null) {
      partnerReminderAfter = Duration.ofDays(2);
    }
    if (partnerAnswerWithin == null) {
      partnerAnswerWithin = Duration.ofDays(3);
    }
    // A cron which is no cron stops the start. It must not wait for the first payout.
    CronExpression.parse(payoutRunCron);

  }

}
