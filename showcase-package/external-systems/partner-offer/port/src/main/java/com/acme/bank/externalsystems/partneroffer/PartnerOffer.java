package com.acme.bank.externalsystems.partneroffer;

/**
 * The partner offer, as the workflow modules see it: the share of a very large loan which a partner bank offers, which it answers later.
 *
 * <p>
 * The interface is named after the role the system plays, not after the product which plays
 * it. A workflow module knows this interface and nothing else. Which system answers, and how the
 * application talks to it, is decided by the adapter on the classpath. The answer does not come
 * back from a call here. It comes later, and the module takes it through {@link PartnerAnswers}.
 * The operations come with the business steps which need them.
 * </p>
 */
public interface PartnerOffer {

  /**
   * Asks a partner bank to take a share of a loan. A second call with the same request reference
   * is not a new request: the partner bank gives the reference of the first one.
   *
   * @param request What the partner bank is asked.
   * @return The reference the partner bank gave the request, which its answer names again.
   */
  String request(
      OfferRequest request);

  /**
   * Reminds a partner bank of a request it has not answered. A second reminder for the same request
   * does nothing, and a partner bank which has answered already needs none.
   *
   * @param partnerReference The reference the partner bank gave the request.
   */
  void remind(
      String partnerReference);

}
