package com.acme.bank.externalsystems.esignature.api.client;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.restclient.autoconfigure.service.HttpServiceClientAutoConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.web.service.registry.ImportHttpServices;

import io.vanillabp.cockpit.support.rest.httpservice.HttpServiceGroupPrefix;

/**
 * Builds the client of the e-signature: an application adds this module, sets the keys below
 * {@value #KEYS} and injects {@link ContractSigningClient}. The start stops with a message if
 * {@code base-url} is missing.
 *
 * <p>
 * Registered in
 * {@code META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports}.
 * </p>
 */
@AutoConfiguration(before = HttpServiceClientAutoConfiguration.class)
@ConditionalOnMissingBean(ContractSigningClient.class)
@ImportHttpServices(group = ContractSigningClientAutoConfiguration.GROUP, types = ContractSigningClient.class)
public class ContractSigningClientAutoConfiguration {

  /** The HTTP service group of the client. */
  public static final String GROUP = "e-signature";

  /** Where the keys of the client are, for example {@code e-signature.client.base-url}. */
  public static final String KEYS = "e-signature.client";

  /**
   * Puts the keys of the group below {@value #KEYS}.
   *
   * @return The prefix of the group.
   */
  @Bean
  public HttpServiceGroupPrefix esignatureClientKeys() {

    return HttpServiceGroupPrefix.of(GROUP, KEYS);

  }

}
