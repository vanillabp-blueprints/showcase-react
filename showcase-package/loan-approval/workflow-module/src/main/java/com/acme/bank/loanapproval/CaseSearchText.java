package com.acme.bank.loanapproval;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * The text the search box of the task list and of the case list looks in: customer name, customer
 * number, the phone number of the customer and the number of the case. The cockpit searches this
 * text and the notes only, so what is not in it cannot be found.
 *
 * <p>
 * A phone number comes with blanks and a plus, and a caller spells it as it likes. So the text
 * holds the number as core banking has it and the digits alone.
 * </p>
 *
 * <p>
 * Only a case which holds the phone number gets it into the text. A credit check or a portfolio
 * review does not hold it, because personal data goes only where it is needed.
 * </p>
 */
public final class CaseSearchText {

  private CaseSearchText() {
  }

  /**
   * The text of a case which holds the phone number of its customer.
   *
   * @param customerName   First and last name of the customer.
   * @param customerNumber The number of the customer, for example {@code C-100001}.
   * @param customerPhone  The phone number of the customer, as core banking has it.
   * @param caseNumber     The number of the case.
   * @return The text to search.
   */
  public static String withPhone(
      final String customerName,
      final String customerNumber,
      final String customerPhone,
      final String caseNumber) {

    return join(customerName, customerNumber, customerPhone, digitsOf(customerPhone), caseNumber);

  }

  /**
   * The text of a case which does not hold the phone number of its customer.
   *
   * @param customerName   First and last name of the customer.
   * @param customerNumber The number of the customer, for example {@code C-100001}.
   * @param caseNumbers    The numbers of the case, and of what belongs to it.
   * @return The text to search.
   */
  public static String withoutPhone(
      final String customerName,
      final String customerNumber,
      final String... caseNumbers) {

    final var parts = new ArrayList<String>(List.of(customerName, customerNumber));
    parts.addAll(List.of(caseNumbers));
    return join(parts.toArray(String[]::new));

  }

  private static String digitsOf(
      final String phone) {

    if (phone == null) {
      return null;
    }
    final var digits = phone.replaceAll("\\D", "");
    return digits.isEmpty() ? null : digits;

  }

  private static String join(
      final String... parts) {

    return java.util.Arrays
        .stream(parts)
        .filter(Objects::nonNull)
        .filter(part -> !part.isBlank())
        .distinct()
        .collect(java.util.stream.Collectors.joining(" "));

  }

}
