package com.acme.bank.loanmaintenance;

import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.simulator.testapi.client.StatusApi;

/**
 * The test API of the simulator, as the tests of this module use it. The simulator is started by
 * the build, or by a developer on the address named by {@code simulator.base-url}.
 */
public final class SimulatorTestApi {

  private static final String DEFAULT_BASE_URL = "http://localhost:8079";

  private final String baseUrl;

  private final StatusApi status;

  private SimulatorTestApi(
      final String baseUrl) {

    this.baseUrl = baseUrl;
    this.status = HttpServiceProxyFactory
        .builderFor(RestClientAdapter.create(RestClient.create(baseUrl)))
        .build()
        .createClient(StatusApi.class);

  }

  /**
   * The simulator the tests use: the one the build started, or the default address.
   *
   * @return The test API.
   */
  public static SimulatorTestApi simulator() {

    return new SimulatorTestApi(System.getProperty("simulator.base-url", DEFAULT_BASE_URL));

  }

  public String baseUrl() {

    return baseUrl;

  }

  /**
   * Whether the simulator answers.
   *
   * @return True if it does.
   */
  public boolean isRunning() {

    try {
      return "running".equals(status.status());
    } catch (ResourceAccessException e) {
      return false;
    }

  }

}
