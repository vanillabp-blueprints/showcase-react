package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.UUID;

import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.simulator.testapi.client.TreasuryApi;

/**
 * Brings a loan request through everything before the contract: the steps of the people, the
 * credit check, and the publication of the interest rates which it waits for. The tests of the
 * contract start here.
 */
final class LoanRequestsWithPublishedRates {

  private final LoanRequestsWithCompleteDocuments upToTheCreditCheck;

  private final AggregateRepository loanRequests;

  private final int port;

  private final TreasuryApi treasury = HttpServiceProxyFactory
      .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
      .build()
      .createClient(TreasuryApi.class);

  LoanRequestsWithPublishedRates(
      final StoredLoanRequests stored,
      final AggregateRepository loanRequests,
      final int port) {

    this.upToTheCreditCheck = new LoanRequestsWithCompleteDocuments(stored, port);
    this.loanRequests = loanRequests;
    this.port = port;

  }

  /**
   * The loan request of a test customer waits for the rates, treasury publishes, and the loan
   * request goes on. Everything which waits for rates goes on, so a test uses it for one loan
   * request at a time.
   *
   * @param customerNumber The customer the loan is for.
   * @return The number of the loan request.
   */
  String of(
      final String customerNumber) {

    return of(customerNumber, new BigDecimal("4000.00"));

  }

  /**
   * As {@link #of(String)}, for a loan of another amount.
   *
   * @param customerNumber The customer the loan is for.
   * @param amount         The amount in EUR.
   * @return The number of the loan request.
   */
  String of(
      final String customerNumber,
      final BigDecimal amount) {

    final var number = upToTheCreditCheck.of(customerNumber, amount);
    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> loanRequests
            .findById(number)
            .filter(found -> found.getStatus() == LoanRequestStatus.WAITING_FOR_INTEREST_RATES)
            .isPresent());
    final var answeredWith = treasury
        .publishInterestRates("http://localhost:" + port + "/api", "TR-IT-" + UUID.randomUUID(), BigDecimal.ZERO)
        .answeredWith();
    assertThat(answeredWith).isEqualTo(204);
    return number;

  }

}
