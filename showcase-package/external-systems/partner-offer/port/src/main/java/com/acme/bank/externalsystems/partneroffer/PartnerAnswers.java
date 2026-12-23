package com.acme.bank.externalsystems.partneroffer;

/**
 * What the bank does when a partner bank answers. The workflow module implements it, the adapter
 * calls it. So the module never sees how the answer arrived.
 */
public interface PartnerAnswers {

  /**
   * Takes an answer. An answer which comes twice changes nothing the second time. An answer which
   * comes after the bank gave up waiting for it is not taken.
   *
   * @param answer What the partner bank answered.
   * @throws UnknownOfferRequestException If no request of the bank waits for the answer.
   * @throws AnswerTooLateException       If the deadline of the request is over.
   */
  void take(
      PartnerAnswer answer) throws UnknownOfferRequestException, AnswerTooLateException;

}
