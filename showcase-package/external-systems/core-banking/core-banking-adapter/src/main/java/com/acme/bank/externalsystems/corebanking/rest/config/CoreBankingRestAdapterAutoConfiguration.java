package com.acme.bank.externalsystems.corebanking.rest.config;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.context.annotation.Bean;

import com.acme.bank.externalsystems.corebanking.CoreBanking;
import com.acme.bank.externalsystems.corebanking.api.client.CoreBankingClient;
import com.acme.bank.externalsystems.corebanking.rest.CoreBankingRestAdapter;

/**
 * The adapter wires itself: an application which has this JAR on its classpath gets a
 * {@link CoreBanking} bean and does nothing else. The client comes from
 * {@code core-banking-api-client}, which builds it from the keys below {@code core-banking.client}.
 *
 * <p>
 * Registered in
 * {@code META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports}.
 * </p>
 */
@AutoConfiguration
public class CoreBankingRestAdapterAutoConfiguration {

  /**
   * The core banking, over REST.
   *
   * @param client The generated client of the core banking.
   * @return The adapter.
   */
  @Bean
  public CoreBanking coreBanking(
      final CoreBankingClient client) {

    return new CoreBankingRestAdapter(client);

  }

}
