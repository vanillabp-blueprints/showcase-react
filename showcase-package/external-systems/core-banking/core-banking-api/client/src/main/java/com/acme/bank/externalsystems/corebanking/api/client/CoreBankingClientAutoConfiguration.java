package com.acme.bank.externalsystems.corebanking.api.client;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.restclient.autoconfigure.service.HttpServiceClientAutoConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.web.service.registry.ImportHttpServices;

import io.vanillabp.cockpit.support.rest.httpservice.HttpServiceGroupPrefix;

/**
 * Builds the client of the core banking: an application adds this module, sets the keys below
 * {@value #KEYS} and injects {@link CoreBankingClient}. The start stops with a message if
 * {@code base-url} is missing.
 *
 * <p>
 * Registered in
 * {@code META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports}.
 * </p>
 */
@AutoConfiguration(before = HttpServiceClientAutoConfiguration.class)
@ConditionalOnMissingBean(CoreBankingClient.class)
@ImportHttpServices(group = CoreBankingClientAutoConfiguration.GROUP, types = CoreBankingClient.class)
public class CoreBankingClientAutoConfiguration {

  /** The HTTP service group of the client. */
  public static final String GROUP = "core-banking";

  /** Where the keys of the client are, for example {@code core-banking.client.base-url}. */
  public static final String KEYS = "core-banking.client";

  /**
   * Puts the keys of the group below {@value #KEYS}.
   *
   * @return The prefix of the group.
   */
  @Bean
  public HttpServiceGroupPrefix corebankingClientKeys() {

    return HttpServiceGroupPrefix.of(GROUP, KEYS);

  }

}
