package com.acme.bank.simulator.partnerbank;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.acme.bank.externalsystems.partneroffer.api.server.DefaultApi;
import com.acme.bank.externalsystems.partneroffer.api.server.model.OfferRequest;
import com.acme.bank.externalsystems.partneroffer.api.server.model.OfferRequestAccepted;

/**
 * The simulated partner banks. They answer like the real ones: 202 and their own reference when
 * they take a request, 200 and the first reference when the same request comes again, 409 for a
 * reminder to a request they answered, 404 for a reference they do not know, and the answer later,
 * by calling the address the bank named.
 *
 * <p>
 * The interface comes from {@link DefaultApi}, generated from {@code partner-bank.yaml}. What the
 * partner banks know, and how each of them behaves, is in {@link PartnerBankRequests}.
 * </p>
 */
@RestController
public class PartnerBankSimulator implements DefaultApi {

  @Autowired
  private PartnerBankRequests requests;

  @Override
  public ResponseEntity<OfferRequestAccepted> requestOffer(
      final OfferRequest offerRequest) {

    if (offerRequest.shareAmount().signum() <= 0) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "shareAmount must be positive.");
    }
    final PartnerBankRequests.Accepted accepted;
    try {
      accepted = requests.accept(offerRequest);
    } catch (IllegalArgumentException notAPartnerBank) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, notAPartnerBank.getMessage());
    }
    return ResponseEntity
        .status(accepted.isNew()
            ? HttpStatus.ACCEPTED
            : HttpStatus.OK)
        .body(new OfferRequestAccepted(accepted.request().partnerReference, accepted.request().requestReference));

  }

  @Override
  public ResponseEntity<Void> remindPartner(
      final String partnerReference) {

    final var request = requests
        .requestOfPartner(partnerReference)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
            "No offer request " + partnerReference + " is known."));
    if (request.isAnswered()) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, partnerReference + " was answered already.");
    }
    requests.remind(request);
    return ResponseEntity
        .noContent()
        .build();

  }

}
