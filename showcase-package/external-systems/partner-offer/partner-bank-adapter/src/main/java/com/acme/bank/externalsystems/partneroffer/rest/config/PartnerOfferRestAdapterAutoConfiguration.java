package com.acme.bank.externalsystems.partneroffer.rest.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.context.annotation.Bean;

import com.acme.bank.externalsystems.partneroffer.PartnerAnswers;
import com.acme.bank.externalsystems.partneroffer.PartnerOffer;
import com.acme.bank.externalsystems.partneroffer.api.client.PartnerOfferClient;
import com.acme.bank.externalsystems.partneroffer.rest.PartnerOfferCallbackController;
import com.acme.bank.externalsystems.partneroffer.rest.PartnerOfferRestAdapter;

/**
 * The adapter wires itself: an application which has this JAR on its classpath gets a
 * {@link PartnerOffer} bean and the address the partner banks call back, and does nothing else.
 * The client comes from {@code partner-bank-api-client}, which builds it from the keys below
 * {@code partner-bank.client}. The address the partner banks call is the key
 * {@code partner-bank.callback-url}. The start stops with a message if it is missing.
 *
 * <p>
 * Registered in
 * {@code META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports}.
 * </p>
 */
@AutoConfiguration
public class PartnerOfferRestAdapterAutoConfiguration {

  /**
   * The partner offer, over REST.
   *
   * @param client      The generated client of the partner offer.
   * @param callbackUrl Where the partner banks answer. It is the address of this application as the
   *                    partner banks reach it.
   * @return The adapter.
   */
  @Bean
  public PartnerOffer partnerOffer(
      final PartnerOfferClient client,
      @Value("${partner-bank.callback-url}") final String callbackUrl) {

    return new PartnerOfferRestAdapter(client, callbackUrl);

  }

  /**
   * The address the partner banks call when they answer.
   *
   * @param answers What the module does with an answer.
   * @return The controller.
   */
  @Bean
  public PartnerOfferCallbackController partnerOfferCallbackController(
      final PartnerAnswers answers) {

    return new PartnerOfferCallbackController(answers);

  }

}
