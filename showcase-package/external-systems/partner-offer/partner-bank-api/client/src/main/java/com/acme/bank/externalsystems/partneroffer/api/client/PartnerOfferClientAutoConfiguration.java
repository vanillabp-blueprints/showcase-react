package com.acme.bank.externalsystems.partneroffer.api.client;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.restclient.autoconfigure.service.HttpServiceClientAutoConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.web.service.registry.ImportHttpServices;

import io.vanillabp.cockpit.support.rest.httpservice.HttpServiceGroupPrefix;

/**
 * Builds the client of the partner offer: an application adds this module, sets the keys below
 * {@value #KEYS} and injects {@link PartnerOfferClient}. The start stops with a message if
 * {@code base-url} is missing.
 *
 * <p>
 * Registered in
 * {@code META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports}.
 * </p>
 */
@AutoConfiguration(before = HttpServiceClientAutoConfiguration.class)
@ConditionalOnMissingBean(PartnerOfferClient.class)
@ImportHttpServices(group = PartnerOfferClientAutoConfiguration.GROUP, types = PartnerOfferClient.class)
public class PartnerOfferClientAutoConfiguration {

  /** The HTTP service group of the client. */
  public static final String GROUP = "partner-bank";

  /** Where the keys of the client are, for example {@code partner-bank.client.base-url}. */
  public static final String KEYS = "partner-bank.client";

  /**
   * Puts the keys of the group below {@value #KEYS}.
   *
   * @return The prefix of the group.
   */
  @Bean
  public HttpServiceGroupPrefix partnerofferClientKeys() {

    return HttpServiceGroupPrefix.of(GROUP, KEYS);

  }

}
