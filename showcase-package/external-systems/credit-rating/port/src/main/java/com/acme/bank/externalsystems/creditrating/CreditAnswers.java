package com.acme.bank.externalsystems.creditrating;

/**
 * What the bank does when the credit agency answers. The workflow module implements it, the
 * adapter calls it. So the module never sees how the answer arrived.
 */
public interface CreditAnswers {

  /**
   * Takes an answer. An answer which comes twice changes nothing the second time.
   *
   * @param answer What the agency reported.
   * @throws UnknownInquiryException If neither reference belongs to an inquiry which waits.
   */
  void take(
      CreditAnswer answer) throws UnknownInquiryException;

}
