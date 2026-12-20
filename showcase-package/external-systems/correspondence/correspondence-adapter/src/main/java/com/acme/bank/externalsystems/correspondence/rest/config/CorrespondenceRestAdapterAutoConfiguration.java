package com.acme.bank.externalsystems.correspondence.rest.config;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.context.annotation.Bean;

import com.acme.bank.externalsystems.correspondence.Correspondence;
import com.acme.bank.externalsystems.correspondence.api.client.CorrespondenceClient;
import com.acme.bank.externalsystems.correspondence.rest.CorrespondenceRestAdapter;

/**
 * The adapter wires itself: an application which has this JAR on its classpath gets a
 * {@link Correspondence} bean and does nothing else. The client comes from
 * {@code correspondence-api-client}, which builds it from the keys below {@code correspondence.client}.
 *
 * <p>
 * Registered in
 * {@code META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports}.
 * </p>
 */
@AutoConfiguration
public class CorrespondenceRestAdapterAutoConfiguration {

  /**
   * The correspondence, over REST.
   *
   * @param client The generated client of the correspondence.
   * @return The adapter.
   */
  @Bean
  public Correspondence correspondence(
      final CorrespondenceClient client) {

    return new CorrespondenceRestAdapter(client);

  }

}
