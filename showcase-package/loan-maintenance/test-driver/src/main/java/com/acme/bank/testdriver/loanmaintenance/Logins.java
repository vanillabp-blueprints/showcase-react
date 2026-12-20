package com.acme.bank.testdriver.loanmaintenance;

import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.testdriver.loanmaintenance.config.ProcessDriverProperties;

import io.vanillabp.cockpit.devshell.simulator.api.client.DevShellUserApi;

/**
 * Logs in the people the driver plays at the simulated cockpit, as a person logs in at the cockpit
 * of the dev shell. Where no simulated cockpit is named, nobody can be logged in.
 */
@Component
public class Logins {

  private final Map<String, String> cookies = new ConcurrentHashMap<>();

  @Autowired
  private ProcessDriverProperties properties;

  /**
   * The cookie which says that the user sent a request.
   *
   * @param user The user name, one of the users of the simulated cockpit.
   * @return The {@code Cookie} header, or empty if no simulated cockpit is named.
   */
  Optional<String> cookieOf(
      final String user) {

    if (!StringUtils.hasText(properties.getLoginUrl())) {
      return Optional.empty();
    }
    return Optional.of(cookies.computeIfAbsent(user, this::login));

  }

  private String login(
      final String user) {

    final var setCookie = HttpServiceProxyFactory
        .builderFor(RestClientAdapter.create(RestClient.create(properties.getLoginUrl())))
        .build()
        .createClient(DevShellUserApi.class)
        .changeUser(user)
        .getHeaders()
        .getFirst(HttpHeaders.SET_COOKIE);
    if (setCookie == null) {
      throw new IllegalStateException("The simulated cockpit at " + properties.getLoginUrl() + " did not log in '" + user + "'");
    }
    return setCookie.substring(0, setCookie.indexOf(';'));

  }

}
