package com.acme.bank.externalsystems.creditrating;

import java.time.LocalDate;

/**
 * What the bank asks the credit agency.
 *
 * @param reference The bank's own reference of the inquiry, which the answer names again.
 * @param purpose   Why the bank asks. The agency keeps the reason with the inquiry.
 * @param customer  The person the report is about.
 */
public record Inquiry(
    String reference,
    Purpose purpose,
    Person customer) {

  /**
   * Why the bank asks for a credit report.
   */
  public enum Purpose {

    /** A new loan. */
    NEW_CREDIT,

    /** An overdraft limit. */
    OVERDRAFT,

    /** A loan the bank has paid out already, which it watches. */
    PORTFOLIO_MONITORING

  }

  /**
   * The person the report is about.
   *
   * @param customerNumber The number of the customer at the bank.
   * @param firstName      The first name.
   * @param lastName       The last name.
   * @param dateOfBirth    The birth date.
   * @param street         Street and house number.
   * @param postalCode     The postal code.
   * @param city           The city.
   * @param country        The country code.
   */
  public record Person(
      String customerNumber,
      String firstName,
      String lastName,
      LocalDate dateOfBirth,
      String street,
      String postalCode,
      String city,
      String country) {
  }

}
