package com.acme.bank.externalsystems.corebanking;

import java.math.BigDecimal;
import java.util.Optional;

/**
 * The core banking, as the workflow modules see it: the customer file, the payout of a loan and the overdraft limit of a current account.
 *
 * <p>
 * The interface is named after the role the system plays, not after the product which plays
 * it. A workflow module knows this interface and nothing else. Which system answers, and how the
 * application talks to it, is decided by the adapter on the classpath. The operations come with
 * the business steps which need them.
 * </p>
 */
public interface CoreBanking {

  /**
   * Reads a customer from the customer file.
   *
   * @param customerNumber The number of the customer, for example {@code C-100001}.
   * @return The customer, or empty if the customer file has nobody with this number.
   */
  Optional<Customer> customer(
      String customerNumber);

  /**
   * Opens a loan account and pays the loan out to the current account of the customer. A second
   * call with the same loan request number opens no second account and pays nothing twice: core
   * banking answers with the loan account of the first call.
   *
   * @param payout What to pay out, to whom.
   * @return The loan account, the same for every call with this loan request number.
   * @throws IllegalArgumentException If core banking refuses the payout, for example because the
   *                                  IBAN does not belong to the customer, or the customer is unknown.
   *                                  The message is the reason it gave.
   */
  LoanAccount payOutLoan(
      LoanPayout payout);

  /**
   * Sets the overdraft limit of a current account. Setting the same limit again with the same
   * reference does nothing: core banking keeps the first one.
   *
   * @param iban      The IBAN of the current account.
   * @param limit     The limit in EUR. It replaces the limit the account has.
   * @param reference The number of the overdraft request. It makes the call repeatable.
   * @throws IllegalArgumentException If core banking refuses the limit, for example because the
   *                                  account does not exist. The message is the reason it gave.
   */
  void setOverdraftLimit(
      String iban,
      BigDecimal limit,
      String reference);

}
