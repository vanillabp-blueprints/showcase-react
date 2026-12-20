package com.acme.bank.loanapproval;


import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestController;

import com.acme.bank.externalsystems.interestrates.api.server.DefaultApi;
import com.acme.bank.externalsystems.interestrates.api.server.model.Problem;
import com.acme.bank.externalsystems.interestrates.api.server.model.Publication;
import com.acme.bank.loanapproval.model.RiskClass;
import com.acme.bank.loanapproval.rates.InterestRate;
import com.acme.bank.loanapproval.rates.InterestRatePublication;
import com.acme.bank.loanapproval.rates.PublicationRefusedException;

/**
 * Driving adapter for treasury: the API the bank offers, generated from {@code treasury.yaml}.
 * Treasury calls it every working day, and every loan request which waits for the rates goes on.
 *
 * <p>
 * The path has no loan request in it on purpose: the publication is meant for nobody in
 * particular. It does not check the token of treasury (the scope {@code rates.publish}), since
 * the bank has no token service of its own in this service.
 * </p>
 */
@RestController
public class TreasuryApiController implements DefaultApi {

  @Autowired
  private InterestRateService interestRates;

  @Override
  public ResponseEntity<Void> publishInterestRates(
      final Publication publication) {

    interestRates.publish(InterestRatePublication
        .builder()
        .publicationId(publication.publicationId())
        .publishedAt(publication.publishedAt())
        .validOn(publication.validOn())
        .rates(publication
            .rates()
            .stream()
            .map(rate -> new InterestRate(
                RiskClass.valueOf(rate
                    .riskClass()
                    .getValue()),
                rate.termFromMonths(),
                rate.termToMonths(),
                rate.ratePercent()))
            .toList())
        .build());
    return ResponseEntity
        .noContent()
        .build();

  }

  /**
   * A publication which cannot be priced with is answered with 400 and a problem detail.
   *
   * @param refused What is wrong.
   * @return The problem as RFC 9457 has it.
   */
  @ExceptionHandler(PublicationRefusedException.class)
  public ResponseEntity<Problem> refused(
      final PublicationRefusedException refused) {

    return ResponseEntity
        .badRequest()
        .contentType(MediaType.APPLICATION_PROBLEM_JSON)
        .body(new Problem("about:blank", "Invalid publication", HttpStatus.BAD_REQUEST.value(),
            refused.getMessage()));

  }

}
