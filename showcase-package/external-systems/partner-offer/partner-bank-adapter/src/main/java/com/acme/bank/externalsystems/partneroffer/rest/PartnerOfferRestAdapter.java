package com.acme.bank.externalsystems.partneroffer.rest;

import java.net.URI;

import org.springframework.web.client.HttpClientErrorException;

import com.acme.bank.externalsystems.partneroffer.OfferRequest;
import com.acme.bank.externalsystems.partneroffer.PartnerOffer;
import com.acme.bank.externalsystems.partneroffer.api.client.PartnerOfferClient;
import com.acme.bank.externalsystems.partneroffer.api.client.model.OfferRequest.CurrencyEnum;
import com.acme.bank.externalsystems.partneroffer.api.client.model.OfferRequest.RiskClassEnum;

/**
 * The partner offer over REST: the port implemented with the generated client. A partner bank
 * answers 202 for a new request and 200 for one it has already, with the same body. It answers by
 * calling the address this adapter gives it with every request, see {@link PartnerOfferCallbackController}.
 *
 * <p>
 * Every partner bank offers the same API. This adapter talks to one address for all of them,
 * and the request reference, which ends with the id of the partner bank, tells them apart.
 * </p>
 */
public class PartnerOfferRestAdapter implements PartnerOffer {

  private final PartnerOfferClient client;

  private final String callbackUrl;

  public PartnerOfferRestAdapter(
      final PartnerOfferClient client,
      final String callbackUrl) {

    this.client = client;
    this.callbackUrl = callbackUrl;

  }

  /**
   * The generated client, which the operations of the port call.
   *
   * @return The client of the partner offer.
   */
  protected PartnerOfferClient client() {

    return client;

  }

  @Override
  public String request(
      final OfferRequest request) {

    return client
        .requestOffer(new com.acme.bank.externalsystems.partneroffer.api.client.model.OfferRequest(
            request.requestReference(),
            request.loanRequestNumber(),
            request.shareAmount(),
            request.loanAmount(),
            CurrencyEnum.EUR,
            request.termMonths(),
            RiskClassEnum.fromValue(request.riskClass()),
            request.creditScore(),
            URI.create(callbackUrl)))
        .partnerReference();

  }

  @Override
  public void remind(
      final String partnerReference) {

    try {
      client.remindPartner(partnerReference);
    } catch (HttpClientErrorException.Conflict answeredBefore) {
      // The partner bank answered while the reminder was on its way: nothing is left to remind of.
    }

  }

}
