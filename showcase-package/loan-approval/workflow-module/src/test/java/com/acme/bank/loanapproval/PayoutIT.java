package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.temporal.ChronoUnit;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.externalsystems.corebanking.CoreBanking;
import com.acme.bank.externalsystems.corebanking.LoanPayout;
import com.acme.bank.loanapproval.api.client.model.CheckContractInput;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanmaintenance.register.LoanRegisterEntries;
import com.acme.bank.simulator.testapi.client.CoreBankingApi;
import com.acme.bank.simulator.testapi.client.model.LoanPayoutRecord;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

/**
 * The end of the loan request: the withdrawal period, the payout run, the payout in core banking
 * and the register of loan-maintenance. The durations of the properties are seconds here: the
 * withdrawal period 3 seconds, 9 seconds for a large loan, the payout run every 5 seconds.
 *
 * <p>
 * Both workflow modules run in this application, as they do in production, so the register is the
 * real register of loan-maintenance and not a stand-in.
 * </p>
 */
@DisplayName("The loan is paid out after the withdrawal period and entered in the register")
class PayoutIT extends ScenarioTest {

  private static final String JANE_ROE = "C-100001";

  private static final BigDecimal JUST_BELOW_LARGE = new BigDecimal("9999.99");

  private static final BigDecimal LARGE = new BigDecimal("10000.00");

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private LoanRegisterEntries register;

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  @Autowired
  private PayoutService payouts;

  @Autowired
  private CoreBanking coreBanking;

  @Autowired
  private PlatformTransactionManager transactionManager;

  private LoanRequestsWithPublishedRates withPublishedRates;

  private final CoreBankingApi coreBankingRecords = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(CoreBankingApi.class);

  @BeforeEach
  void prepare() {

    withPublishedRates = new LoanRequestsWithPublishedRates(
        new StoredLoanRequests(loanRequests, transactionManager), loanRequests, PORT);

  }

  /** A loan the customer signed and the back office checked: the process goes on with the copies. */
  private String checkedLoanOf(
      final BigDecimal amount) {

    final var number = withPublishedRates.of(JANE_ROE, amount);
    final var frank = CockpitUsers.callingAs("frank", PORT);
    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> openCheckOf(number) != null);
    frank.completeCheckContract(number, openCheckOf(number), new CheckContractInput(true, true));
    return number;

  }

  private String openCheckOf(
      final String number) {

    try {
      return CockpitUsers
          .callingAs("frank", PORT)
          .openCheckContract(number)
          .taskId();
    } catch (HttpClientErrorException.NotFound notOpen) {
      return null;
    }

  }

  private LoanPayoutRecord payoutOf(
      final String number) {

    try {
      return coreBankingRecords.loanPayout(number);
    } catch (HttpClientErrorException.NotFound notPaidOut) {
      return null;
    }

  }

  @Test
  @DisplayName("AC-35 a loan below 10,000.00 EUR waits for the withdrawal period counted from the signing, and nothing is paid out before it is over")
  void aSmallLoanWaitsForTheShortWithdrawalPeriod() {

    final var number = checkedLoanOf(JUST_BELOW_LARGE);

    final var waiting = awaitAggregate(loanRequests, number,
        found -> found.getStatus() == LoanRequestStatus.WITHDRAWAL_PERIOD);
    assertThat(Duration.between(waiting.getContractSignedAt(), waiting.getWithdrawalPeriodEndsAt()))
        .as("the property withdrawal-period")
        .isEqualTo(Duration.ofSeconds(3));
    assertThat(payoutOf(number)).as("nothing is paid out during the withdrawal period").isNull();
    assertThat(waiting.getLoanAccountNumber()).isNull();

    final var paidOut = awaitAggregate(loanRequests, number, SCHEDULER_TIMEOUT,
        found -> found.getStatus() == LoanRequestStatus.PAID_OUT);
    assertThat(paidOut.getPaidOutAt()).isAfterOrEqualTo(paidOut
        .getWithdrawalPeriodEndsAt()
        .truncatedTo(ChronoUnit.SECONDS));

  }

  @Test
  @DisplayName("AC-35 a loan of 10,000.00 EUR waits for the longer withdrawal period of a large loan")
  void aLargeLoanWaitsForTheLongWithdrawalPeriod() {

    final var number = checkedLoanOf(LARGE);

    final var waiting = awaitAggregate(loanRequests, number,
        found -> found.getStatus() == LoanRequestStatus.WITHDRAWAL_PERIOD);
    assertThat(Duration.between(waiting.getContractSignedAt(), waiting.getWithdrawalPeriodEndsAt()))
        .as("the property large-loan-withdrawal-period")
        .isEqualTo(Duration.ofSeconds(9));
    assertThat(payoutOf(number)).isNull();

    final var paidOut = awaitAggregate(loanRequests, number, SCHEDULER_TIMEOUT,
        found -> found.getStatus() == LoanRequestStatus.PAID_OUT);
    assertThat(paidOut.getPaidOutAt()).isAfterOrEqualTo(paidOut
        .getWithdrawalPeriodEndsAt()
        .truncatedTo(ChronoUnit.SECONDS));
    assertThat(Duration.between(paidOut.getContractSignedAt(), paidOut.getPaidOutAt()))
        .as("not before the withdrawal period of a large loan is over")
        .isGreaterThanOrEqualTo(Duration.ofSeconds(8));

  }

  @Test
  @DisplayName("AC-35 after the withdrawal period the loan waits for the next payout run, which the property sets")
  void afterTheWithdrawalPeriodTheLoanWaitsForThePayoutRun() {

    final var number = checkedLoanOf(JUST_BELOW_LARGE);

    final var waiting = awaitAggregate(loanRequests, number, SCHEDULER_TIMEOUT,
        found -> found.getStatus() == LoanRequestStatus.WAITING_FOR_PAYOUT);

    assertThat(waiting.getPayoutRunAt()).isAfterOrEqualTo(waiting
        .getWithdrawalPeriodEndsAt()
        .truncatedTo(ChronoUnit.SECONDS));
    assertThat(waiting
        .getPayoutRunAt()
        .getSecond() % 5).as("the cron of the property is every 5 seconds").isZero();
    assertThat(waiting
        .getPayoutRunAt()
        .getNano()).isZero();

  }

  @Test
  @DisplayName("AC-36 at the next payout run core banking pays the loan out once, the loan is in the register and the case ends as Paid out")
  void theNextPayoutRunPaysTheLoanOut() {

    final var number = checkedLoanOf(JUST_BELOW_LARGE);

    final var paidOut = awaitAggregate(loanRequests, number, SCHEDULER_TIMEOUT,
        found -> found.getStatus() == LoanRequestStatus.PAID_OUT);

    final var payout = payoutOf(number);
    assertThat(payout).isNotNull();
    assertThat(payout.loanAccountNumber()).isEqualTo(paidOut.getLoanAccountNumber()).startsWith("LA-");
    assertThat(payout.requestsReceived()).as("one call, one payout").isEqualTo(1);
    assertThat(payout.accountsOpened()).isEqualTo(1);
    assertThat(payout.customerNumber()).isEqualTo(JANE_ROE);
    assertThat(payout.amount()).isEqualByComparingTo("9999.99");
    assertThat(payout.termMonths()).isEqualTo(24);
    assertThat(payout.interestRatePercent()).isEqualByComparingTo(paidOut.getInterestRatePercent());
    assertThat(payout.monthlyInstalment()).isEqualByComparingTo(paidOut.getMonthlyInstalment());
    assertThat(payout.payoutIban()).isEqualTo(paidOut.getCustomerCurrentAccount());
    assertThat(payout.partnerBankId()).isNull();
    assertThat(payout.paidOutAt()).isAfterOrEqualTo(paidOut
        .getPayoutRunAt()
        .minusSeconds(1));

    final var entry = register
        .findById(paidOut.getLoanAccountNumber())
        .orElseThrow();
    assertThat(entry.getLoanRequestNumber()).isEqualTo(number);
    assertThat(entry.getCustomerNumber()).isEqualTo(JANE_ROE);
    assertThat(entry.getCustomerName()).isEqualTo("Jane Roe");
    assertThat(entry.getAmount()).isEqualByComparingTo("9999.99");
    assertThat(entry.getTermMonths()).isEqualTo(24);
    assertThat(entry.getPayoutDate()).isEqualTo(paidOut
        .getPaidOutAt()
        .toLocalDate());
    assertThat(entry.getScoreAtPayout()).isEqualTo(820);
    assertThat(entry.getLastKnownScore()).isEqualTo(820);
    assertThat(entry.getLastReviewDate()).isNull();
    assertThat(entry.isOnWatchList()).isFalse();
    assertThat(register.findAll().stream().filter(found -> found.getLoanRequestNumber().equals(number)))
        .as("the loan is in the register once")
        .hasSize(1);

    final var ended = CockpitCases.awaitCase(cockpit, number, workflow -> workflow.getEndedAt() != null);
    assertThat(ended
        .getDetails()
        .get("status")
        .toString()).contains("Paid out");
    assertThat(ended
        .getDetails()
        .get("loanAccountNumber")).as("the case page shows the loan account").isEqualTo(paidOut.getLoanAccountNumber());

  }

  @Test
  @DisplayName("AC-36 a second call of core banking for the same loan request opens no second account and pays nothing twice")
  void coreBankingPaysOutOnceHoweverOftenTheBankAsks() {

    final var number = "LR-IT-PAYOUT-" + System.nanoTime();
    final var payout = new LoanPayout(number, JANE_ROE, new BigDecimal("5000.00"), 12, new BigDecimal("5.40"),
        new BigDecimal("428.10"), "AT611904300234573201", null);

    final var first = coreBanking.payOutLoan(payout);
    final var second = coreBanking.payOutLoan(payout);

    assertThat(second.loanAccountNumber()).isEqualTo(first.loanAccountNumber());
    final var record = payoutOf(number);
    assertThat(record.requestsReceived()).isEqualTo(2);
    assertThat(record.accountsOpened()).isEqualTo(1);

  }

  @Test
  @DisplayName("AC-36 core banking refuses an IBAN which is not the customer's and a customer it does not know")
  void coreBankingRefusesWhatIsNotTheCustomers() {

    final var number = "LR-IT-REFUSED-" + System.nanoTime();

    org.assertj.core.api.Assertions
        .assertThatThrownBy(() -> coreBanking.payOutLoan(new LoanPayout(number, JANE_ROE, new BigDecimal("5000.00"), 12,
            new BigDecimal("5.40"), new BigDecimal("428.10"), "AT000000000000000000", null)))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessageContaining("IBAN");
    org.assertj.core.api.Assertions
        .assertThatThrownBy(() -> coreBanking.payOutLoan(new LoanPayout(number, "C-199999", new BigDecimal("5000.00"), 12,
            new BigDecimal("5.40"), new BigDecimal("428.10"), "AT611904300234573201", null)))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessageContaining("does not exist");
    assertThat(payoutOf(number)).isNull();

  }

  @Test
  @DisplayName("AC-36 the step Pay out loan delivered a second time pays nothing again")
  void aSecondDeliveryOfThePayoutStepPaysNothingAgain() {

    final var number = checkedLoanOf(JUST_BELOW_LARGE);
    final var paidOut = awaitAggregate(loanRequests, number, SCHEDULER_TIMEOUT,
        found -> found.getStatus() == LoanRequestStatus.PAID_OUT);

    new TransactionTemplate(transactionManager).executeWithoutResult(status -> payouts.payOut(loanRequests
        .findById(number)
        .orElseThrow()));

    assertThat(payoutOf(number).requestsReceived()).as("the second delivery did not call core banking").isEqualTo(1);
    assertThat(loanRequests
        .findById(number)
        .orElseThrow()
        .getLoanAccountNumber()).isEqualTo(paidOut.getLoanAccountNumber());

  }

}
