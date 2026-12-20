package com.acme.bank.externalsystems.partneroffer.rest;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

import com.acme.bank.externalsystems.partneroffer.AnswerTooLateException;
import com.acme.bank.externalsystems.partneroffer.PartnerAnswer;
import com.acme.bank.externalsystems.partneroffer.PartnerAnswers;
import com.acme.bank.externalsystems.partneroffer.UnknownOfferRequestException;
import com.acme.bank.externalsystems.partneroffer.callback.server.DefaultApi;

/**
 * The address the partner banks call when they answer with an offer or a refusal. The paths and
 * the answers come from {@link DefaultApi}, generated from {@code partner-bank-callback.yaml}. The
 * controller only turns the answer into the words of the port and hands it to the module.
 *
 * <p>
 * The bank answers 204 when it took the answer, and also when it took the same answer before. It
 * answers 404 when it does not know the request and 409 when the deadline of the request is over. The
 * partner bank tries again on any other
 * answer, so a failure of the module is not hidden here.
 * </p>
 */
@RestController
public class PartnerOfferCallbackController implements DefaultApi {

  private final PartnerAnswers answers;

  public PartnerOfferCallbackController(
      final PartnerAnswers answers) {

    this.answers = answers;

  }

  @Override
  public ResponseEntity<Void> partnerAnswered(
      final com.acme.bank.externalsystems.partneroffer.callback.server.model.PartnerAnswer partnerAnswer) {

    final var answer = new PartnerAnswer(
        partnerAnswer.partnerReference(),
        partnerAnswer.requestReference(),
        PartnerAnswer.Outcome.valueOf(partnerAnswer
            .answer()
            .name()),
        partnerAnswer.fundingMarginPercent(),
        partnerAnswer.shareAmount(),
        partnerAnswer.validUntil(),
        partnerAnswer.refusalReason());
    try {
      answers.take(answer);
      return ResponseEntity
          .noContent()
          .build();
    } catch (UnknownOfferRequestException unknown) {
      return ResponseEntity
          .notFound()
          .build();
    } catch (AnswerTooLateException tooLate) {
      return ResponseEntity
          .status(HttpStatus.CONFLICT)
          .build();
    }

  }

}
