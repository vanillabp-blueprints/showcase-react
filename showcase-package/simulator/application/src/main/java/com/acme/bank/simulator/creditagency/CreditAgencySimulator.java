package com.acme.bank.simulator.creditagency;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

import com.acme.bank.externalsystems.creditrating.api.server.DefaultApi;
import com.acme.bank.externalsystems.creditrating.api.server.model.CreditReportAccepted;
import com.acme.bank.externalsystems.creditrating.api.server.model.CreditReportRequest;

/**
 * The simulated credit agency. It answers like the real one: 202 and its own reference when it
 * takes a request, 200 and the first reference when the same request comes again, and the score
 * later, by calling the address the bank named.
 *
 * <p>
 * The interface comes from {@link DefaultApi}, generated from {@code credit-agency.yaml}. What
 * the agency knows, and when it answers, is in {@link CreditAgencyInquiries}.
 * </p>
 */
@RestController
public class CreditAgencySimulator implements DefaultApi {

  @Autowired
  private CreditAgencyInquiries inquiries;

  @Override
  public ResponseEntity<CreditReportAccepted> requestCreditReport(
      final CreditReportRequest creditReportRequest) {

    final var accepted = inquiries.accept(creditReportRequest);
    return ResponseEntity
        .status(accepted.isNew()
            ? HttpStatus.ACCEPTED
            : HttpStatus.OK)
        .body(new CreditReportAccepted(accepted.inquiry().agencyReference,
            accepted.inquiry().requestReference));

  }

}
