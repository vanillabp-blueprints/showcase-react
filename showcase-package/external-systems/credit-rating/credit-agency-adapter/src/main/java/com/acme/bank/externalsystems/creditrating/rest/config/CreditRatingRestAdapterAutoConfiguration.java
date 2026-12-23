package com.acme.bank.externalsystems.creditrating.rest.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.context.annotation.Bean;

import com.acme.bank.externalsystems.creditrating.CreditAnswers;
import com.acme.bank.externalsystems.creditrating.CreditRating;
import com.acme.bank.externalsystems.creditrating.api.client.CreditRatingClient;
import com.acme.bank.externalsystems.creditrating.rest.CreditAgencyCallbackController;
import com.acme.bank.externalsystems.creditrating.rest.CreditRatingRestAdapter;

/**
 * The adapter wires itself: an application which has this JAR on its classpath gets a
 * {@link CreditRating} bean and the address the agency calls back, and does nothing else. The
 * client comes from {@code credit-agency-api-client}, which builds it from the keys below
 * {@code credit-agency.client}. The address the agency calls is the key
 * {@code credit-agency.callback-url}. The start stops with a message if it is missing.
 *
 * <p>
 * Registered in
 * {@code META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports}.
 * </p>
 */
@AutoConfiguration
public class CreditRatingRestAdapterAutoConfiguration {

  /**
   * The credit rating, over REST.
   *
   * @param client      The generated client of the credit rating.
   * @param callbackUrl Where the agency reports the score. It is the address of this
   *                    application as the agency reaches it.
   * @return The adapter.
   */
  @Bean
  public CreditRating creditRating(
      final CreditRatingClient client,
      @Value("${credit-agency.callback-url}") final String callbackUrl) {

    return new CreditRatingRestAdapter(client, callbackUrl);

  }

  /**
   * The address the agency calls with a score.
   *
   * @param answers What the module does with an answer.
   * @return The controller.
   */
  @Bean
  public CreditAgencyCallbackController creditAgencyCallbackController(
      final CreditAnswers answers) {

    return new CreditAgencyCallbackController(answers);

  }

}
