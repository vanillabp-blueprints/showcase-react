package com.acme.bank.simulator.creditagency;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.acme.bank.simulator.testapi.server.CreditAgencyApi;
import com.acme.bank.simulator.testapi.server.model.AgencyInquiry;

/**
 * The part of the test API which tells what the simulated credit agency was asked and makes it
 * answer again. The paths and the parameters come from {@link CreditAgencyApi}, generated from
 * {@code simulator/api/simulator-test-api.yaml}.
 */
@RestController
public class CreditAgencyTestApiController implements CreditAgencyApi {

  @Autowired
  private CreditAgencyInquiries inquiries;

  @Override
  public ResponseEntity<AgencyInquiry> inquiry(
      final String requestReference) {

    final var inquiry = inquiryOf(requestReference);
    return ResponseEntity.ok(new AgencyInquiry(
        inquiry.requestReference,
        inquiry.agencyReference,
        inquiry.purpose,
        inquiry.customerNumber,
        inquiry.requestsReceived.get(),
        inquiry.answersTaken.get(),
        inquiry.lastAnswerStatus));

  }

  @Override
  public ResponseEntity<Void> answerAgain(
      final String requestReference) {

    final var inquiry = inquiryOf(requestReference);
    if (inquiry.score.isEmpty()) {
      throw new ResponseStatusException(HttpStatus.CONFLICT,
          "The agency never answers customer " + inquiry.customerNumber + ", so it has no answer to send.");
    }
    inquiries.answerAgain(inquiry);
    return ResponseEntity
        .noContent()
        .build();

  }

  private CreditAgencyInquiries.Inquiry inquiryOf(
      final String requestReference) {

    return inquiries
        .inquiry(requestReference)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
            "The agency was never asked with the reference " + requestReference + "."));

  }

}
