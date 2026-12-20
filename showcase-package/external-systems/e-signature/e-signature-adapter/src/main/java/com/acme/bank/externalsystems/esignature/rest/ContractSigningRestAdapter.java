package com.acme.bank.externalsystems.esignature.rest;

import java.net.URI;
import java.util.Base64;

import org.springframework.web.client.HttpClientErrorException;

import com.acme.bank.externalsystems.esignature.ContractSigning;
import com.acme.bank.externalsystems.esignature.ContractToSign;
import com.acme.bank.externalsystems.esignature.api.client.ContractSigningClient;
import com.acme.bank.externalsystems.esignature.api.client.model.EnvelopeRequest;
import com.acme.bank.externalsystems.esignature.api.client.model.Signer;

/**
 * The e-signature over REST: the port implemented with the generated client. The service
 * answers 201 for a new envelope and 200 for one it has already, with the same body. It reports
 * by calling the address this adapter gives it with every contract, see {@link ContractSigningCallbackController}.
 */
public class ContractSigningRestAdapter implements ContractSigning {

  private final ContractSigningClient client;

  private final String callbackUrl;

  public ContractSigningRestAdapter(
      final ContractSigningClient client,
      final String callbackUrl) {

    this.client = client;
    this.callbackUrl = callbackUrl;

  }

  /**
   * The generated client, which the operations of the port call.
   *
   * @return The client of the e-signature.
   */
  protected ContractSigningClient client() {

    return client;

  }

  @Override
  public String send(
      final ContractToSign contract) {

    final var signer = contract.signer();
    return client
        .createEnvelope(new EnvelopeRequest(
            contract.documentReference(),
            contract.title(),
            Base64
                .getEncoder()
                .encodeToString(contract.pdf()),
            new Signer(signer.name(), signer.email(), Signer.LanguageEnum.fromValue(signer.language())),
            contract.expiresAt(),
            URI.create(callbackUrl)))
        .envelopeId();

  }

  @Override
  public boolean voidEnvelope(
      final String envelopeId) {

    try {
      client.voidEnvelope(envelopeId);
      return true;
    } catch (HttpClientErrorException.Conflict completed) {
      return false;
    }

  }

}
