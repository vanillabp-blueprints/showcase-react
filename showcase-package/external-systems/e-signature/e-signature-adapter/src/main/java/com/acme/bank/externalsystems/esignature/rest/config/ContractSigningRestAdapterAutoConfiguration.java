package com.acme.bank.externalsystems.esignature.rest.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.context.annotation.Bean;

import com.acme.bank.externalsystems.esignature.ContractSigning;
import com.acme.bank.externalsystems.esignature.SignatureEvents;
import com.acme.bank.externalsystems.esignature.api.client.ContractSigningClient;
import com.acme.bank.externalsystems.esignature.rest.ContractSigningCallbackController;
import com.acme.bank.externalsystems.esignature.rest.ContractSigningRestAdapter;

/**
 * The adapter wires itself: an application which has this JAR on its classpath gets a
 * {@link ContractSigning} bean and the address the service calls back, and does nothing else.
 * The client comes from {@code e-signature-api-client}, which builds it from the keys below
 * {@code e-signature.client}. The address the service calls is the key
 * {@code e-signature.callback-url}. The start stops with a message if it is missing.
 *
 * <p>
 * Registered in
 * {@code META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports}.
 * </p>
 */
@AutoConfiguration
public class ContractSigningRestAdapterAutoConfiguration {

  /**
   * The e-signature, over REST.
   *
   * @param client      The generated client of the e-signature.
   * @param callbackUrl Where the service reports the signature. It is the address of this
   *                    application as the service reaches it.
   * @return The adapter.
   */
  @Bean
  public ContractSigning contractSigning(
      final ContractSigningClient client,
      @Value("${e-signature.callback-url}") final String callbackUrl) {

    return new ContractSigningRestAdapter(client, callbackUrl);

  }

  /**
   * The address the e-signature service calls when the signer signed or declined.
   *
   * @param events What the module does with an event.
   * @return The controller.
   */
  @Bean
  public ContractSigningCallbackController contractSigningCallbackController(
      final SignatureEvents events) {

    return new ContractSigningCallbackController(events);

  }

}
