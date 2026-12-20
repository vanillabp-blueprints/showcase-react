package com.acme.bank.loanapproval.rates;

/**
 * Treasury sent a publication the bank cannot price with. Nothing was kept, and no loan request
 * went on.
 */
public class PublicationRefusedException extends RuntimeException {

  private static final long serialVersionUID = 1L;

  /**
   * @param detail What is wrong, in words treasury can read.
   */
  public PublicationRefusedException(
      final String detail) {

    super(detail);

  }

}
