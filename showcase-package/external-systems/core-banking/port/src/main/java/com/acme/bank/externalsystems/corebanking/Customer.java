package com.acme.bank.externalsystems.corebanking;

import java.time.LocalDate;
import java.util.List;

/**
 * A customer of the bank, as the customer file knows the person.
 *
 * @param customerNumber    The number which people say on the phone, for example {@code C-100001}.
 * @param firstName         The first name.
 * @param lastName          The last name.
 * @param dateOfBirth       The birth date.
 * @param phone             The phone number.
 * @param email             The e-mail address.
 * @param preferredLanguage The language of letters and calls, {@code en} or {@code de}.
 * @param address           Where the customer lives.
 * @param advisor           The user name of the advisor who looks after the customer.
 * @param currentAccounts   The IBANs of the current accounts, the first one is the main account.
 */
public record Customer(
    String customerNumber,
    String firstName,
    String lastName,
    LocalDate dateOfBirth,
    String phone,
    String email,
    String preferredLanguage,
    Address address,
    String advisor,
    List<String> currentAccounts) {

  /**
   * The full name, as it stands in titles and on forms.
   *
   * @return First name and last name.
   */
  public String name() {

    return firstName + " " + lastName;

  }

  /**
   * The address of a customer.
   *
   * @param street     Street and house number.
   * @param postalCode The postal code.
   * @param city       The city.
   * @param country    The country code.
   */
  public record Address(
      String street,
      String postalCode,
      String city,
      String country) {
  }

}
