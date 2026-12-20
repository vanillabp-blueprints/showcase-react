package com.acme.bank.loanapproval;

import static com.acme.bank.loanapproval.SimulatorTestApi.simulator;

import org.springframework.http.HttpHeaders;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.loanapproval.api.client.LoanApprovalApi;

import io.vanillabp.cockpit.devshell.simulator.api.client.DevShellUserApi;

/**
 * People who are logged in at the cockpit of the tests, which is the simulator. A person logs in
 * at the simulator and gets the cookie the cockpit sets. The module hands the cookie of a request
 * on to the cockpit and asks who sent it, so a test calls the module with that cookie, as the
 * form in the browser does.
 */
final class CockpitUsers {

  private CockpitUsers() {
  }

  /**
   * The cookie the simulator sets when the user logs in.
   *
   * @param user The user name, one of the users of the simulator.
   * @return The {@code Cookie} header which says that the user sent the request.
   */
  static String cookieOf(
      final String user) {

    final var login = HttpServiceProxyFactory
        .builderFor(RestClientAdapter.create(RestClient.create(simulator().baseUrl())))
        .build()
        .createClient(DevShellUserApi.class);
    final var setCookie = login
        .changeUser(user)
        .getHeaders()
        .getFirst(HttpHeaders.SET_COOKIE);
    if (setCookie == null) {
      throw new IllegalStateException("The simulator did not log in '" + user + "'");
    }
    return setCookie.substring(0, setCookie.indexOf(';'));

  }

  /**
   * The API of the module, called as the form of a user calls it.
   *
   * @param user The user name. Nobody is logged in if it is {@code null}.
   * @param port The port of the application under test.
   * @return The client of the API of the module.
   */
  static LoanApprovalApi callingAs(
      final String user,
      final int port) {

    final var client = RestClient
        .builder()
        .baseUrl("http://localhost:" + port);
    if (user != null) {
      client.defaultHeader(HttpHeaders.COOKIE, cookieOf(user));
    }
    return HttpServiceProxyFactory
        .builderFor(RestClientAdapter.create(client.build()))
        .build()
        .createClient(LoanApprovalApi.class);

  }

  /**
   * The API of the module loan-maintenance, called as the form of a user calls it.
   *
   * @param user The user name. Nobody is logged in if it is {@code null}.
   * @param port The port of the application under test.
   * @return The client of the API of the module.
   */
  static com.acme.bank.loanmaintenance.api.client.LoanMaintenanceApi callingMaintenanceAs(
      final String user,
      final int port) {

    final var client = RestClient
        .builder()
        .baseUrl("http://localhost:" + port);
    if (user != null) {
      client.defaultHeader(HttpHeaders.COOKIE, cookieOf(user));
    }
    return HttpServiceProxyFactory
        .builderFor(RestClientAdapter.create(client.build()))
        .build()
        .createClient(com.acme.bank.loanmaintenance.api.client.LoanMaintenanceApi.class);

  }

}
