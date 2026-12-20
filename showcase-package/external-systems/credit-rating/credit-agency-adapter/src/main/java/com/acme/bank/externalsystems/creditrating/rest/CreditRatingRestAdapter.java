package com.acme.bank.externalsystems.creditrating.rest;

import java.net.URI;

import com.acme.bank.externalsystems.creditrating.CreditRating;
import com.acme.bank.externalsystems.creditrating.Inquiry;
import com.acme.bank.externalsystems.creditrating.api.client.CreditRatingClient;
import com.acme.bank.externalsystems.creditrating.api.client.model.Address;
import com.acme.bank.externalsystems.creditrating.api.client.model.CreditReportRequest;
import com.acme.bank.externalsystems.creditrating.api.client.model.Customer;
import com.acme.bank.externalsystems.creditrating.api.client.model.InquiryPurpose;

/**
 * The credit rating over REST: the port implemented with the generated client. The agency
 * answers by calling the address this adapter gives it with every request, see
 * {@link CreditAgencyCallbackController}.
 */
public class CreditRatingRestAdapter implements CreditRating {

  private final CreditRatingClient client;

  private final String callbackUrl;

  public CreditRatingRestAdapter(
      final CreditRatingClient client,
      final String callbackUrl) {

    this.client = client;
    this.callbackUrl = callbackUrl;

  }

  /**
   * The generated client, which the operations of the port call.
   *
   * @return The client of the credit rating.
   */
  protected CreditRatingClient client() {

    return client;

  }

  @Override
  public String ask(
      final Inquiry inquiry) {

    final var person = inquiry.customer();
    final var accepted = client.requestCreditReport(new CreditReportRequest(
        inquiry.reference(),
        InquiryPurpose.valueOf(inquiry
            .purpose()
            .name()),
        new Customer(
            person.customerNumber(),
            person.firstName(),
            person.lastName(),
            person.dateOfBirth(),
            new Address(person.street(), person.postalCode(), person.city(), person.country())),
        URI.create(callbackUrl)));
    return accepted.agencyReference();

  }

}
