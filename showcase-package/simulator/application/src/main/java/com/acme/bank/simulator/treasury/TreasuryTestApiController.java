package com.acme.bank.simulator.treasury;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.concurrent.atomic.AtomicInteger;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.externalsystems.interestrates.api.client.DefaultApi;
import com.acme.bank.simulator.testapi.server.TreasuryApi;
import com.acme.bank.simulator.testapi.server.model.PublishedRates;

/**
 * The simulated treasury. The real one calls the bank every working day at about 10:00. The
 * simulated one does it when somebody asks, through the test API, with the generated client of
 * the interest rate API of the bank. The paths and the parameters come from {@link TreasuryApi},
 * generated from {@code simulator/api/simulator-test-api.yaml}.
 */
@RestController
public class TreasuryTestApiController implements TreasuryApi {

  private static final Logger log = LoggerFactory.getLogger(TreasuryTestApiController.class);

  /** Numbers the publications of one day, so an id is never used twice. */
  private final AtomicInteger counter = new AtomicInteger();

  private final String defaultBankUrl;

  public TreasuryTestApiController(
      @Value("${simulator.treasury.bank-url:http://localhost:8090/api}") final String defaultBankUrl) {

    this.defaultBankUrl = defaultBankUrl;

  }

  @Override
  public ResponseEntity<PublishedRates> publishInterestRates(
      final String bankUrl,
      final String publicationId,
      final BigDecimal rateShift) {

    final var id = (publicationId != null)
        ? publicationId
        : "TR-" + LocalDate.now() + "-" + counter.incrementAndGet();
    final var publication = ExampleRates.publication(id, (rateShift != null) ? rateShift : BigDecimal.ZERO);
    final var address = (bankUrl != null) ? bankUrl : defaultBankUrl;

    final var answeredWith = send(publication, address);

    log.info("Treasury published the interest rates '{}' to {}: the bank answered {}", id, address, answeredWith);
    return ResponseEntity.ok(new PublishedRates(id, answeredWith));

  }

  private static int send(
      final com.acme.bank.externalsystems.interestrates.api.client.model.Publication publication,
      final String address) {

    final var bank = HttpServiceProxyFactory
        .builderFor(RestClientAdapter.create(RestClient.create(address)))
        .build()
        .createClient(DefaultApi.class);
    try {
      bank.publishInterestRates(publication);
      return 204;
    } catch (RestClientResponseException refused) {
      return refused.getStatusCode().value();
    }

  }

}
