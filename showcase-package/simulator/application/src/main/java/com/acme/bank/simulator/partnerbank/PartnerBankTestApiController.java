package com.acme.bank.simulator.partnerbank;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.acme.bank.simulator.testapi.server.PartnerBankApi;
import com.acme.bank.simulator.testapi.server.model.PartnerRequestRecord;

/**
 * The part of the test API which tells what the simulated partner banks were asked and what they
 * answered, and which makes a partner bank silent. The paths and the parameters come from {@link PartnerBankApi}, generated from
 * {@code simulator/api/simulator-test-api.yaml}.
 */
@RestController
public class PartnerBankTestApiController implements PartnerBankApi {

  @Autowired
  private PartnerBankRequests requests;

  @Override
  public ResponseEntity<PartnerRequestRecord> partnerRequest(
      final String requestReference) {

    final var request = requests
        .request(requestReference)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
            "No partner bank was asked with the reference " + requestReference + "."));
    return ResponseEntity.ok(new PartnerRequestRecord(
        request.requestReference,
        request.partnerReference,
        request.partnerBankId,
        request.loanRequestNumber,
        request.shareAmount,
        request.loanAmount,
        request.currency,
        request.termMonths,
        request.riskClass,
        request.creditScore,
        request.callbackUrl.toString(),
        request.receivedAt,
        request.requestsReceived.get(),
        request.remindersReceived.get(),
        request.status,
        request.answersTaken.get(),
        request.lastAnswerStatus));

  }

  @Override
  public ResponseEntity<Void> silencePartnerBank(
      final String partnerBankId) {

    requests.silence(partnerBankId);
    return ResponseEntity
        .noContent()
        .build();

  }

  @Override
  public ResponseEntity<Void> unsilencePartnerBank(
      final String partnerBankId) {

    requests.unsilence(partnerBankId);
    return ResponseEntity
        .noContent()
        .build();

  }

}
