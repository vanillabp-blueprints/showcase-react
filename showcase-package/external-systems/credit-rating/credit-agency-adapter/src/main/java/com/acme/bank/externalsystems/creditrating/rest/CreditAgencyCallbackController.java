package com.acme.bank.externalsystems.creditrating.rest;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

import com.acme.bank.externalsystems.creditrating.CreditAnswer;
import com.acme.bank.externalsystems.creditrating.CreditAnswers;
import com.acme.bank.externalsystems.creditrating.UnknownInquiryException;
import com.acme.bank.externalsystems.creditrating.callback.server.DefaultApi;
import com.acme.bank.externalsystems.creditrating.callback.server.model.CreditReport;

/**
 * The address the credit agency calls with a score. The paths and the answers come from
 * {@link DefaultApi}, generated from {@code credit-agency-callback.yaml}. The controller only
 * turns the report into the words of the port and hands it to the module.
 *
 * <p>
 * The bank answers 204 when it took the score, and also when it took the same answer before. It
 * answers 404 when it knows neither reference. The agency tries again for 24 hours on any other
 * answer, so a failure of the module is not hidden here.
 * </p>
 */
@RestController
public class CreditAgencyCallbackController implements DefaultApi {

  private final CreditAnswers answers;

  public CreditAgencyCallbackController(
      final CreditAnswers answers) {

    this.answers = answers;

  }

  @Override
  public ResponseEntity<Void> creditReportReady(
      final CreditReport creditReport) {

    final var answer = new CreditAnswer(
        creditReport.agencyReference(),
        creditReport.requestReference(),
        creditReport.score(),
        creditReport.reportedAt());
    try {
      answers.take(answer);
      return ResponseEntity
          .noContent()
          .build();
    } catch (UnknownInquiryException unknown) {
      return ResponseEntity
          .notFound()
          .build();
    }

  }

}
