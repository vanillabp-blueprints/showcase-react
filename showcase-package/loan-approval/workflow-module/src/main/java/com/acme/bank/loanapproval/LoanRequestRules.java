package com.acme.bank.loanapproval;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

import com.acme.bank.loanapproval.LoanRequestRefusedException.Problem;

/**
 * What the bank accepts in a loan request, before it looks for the customer. These are rules of
 * the business: the smallest and the largest loan, the shortest and the longest term.
 */
final class LoanRequestRules {

  static final BigDecimal SMALLEST_AMOUNT = new BigDecimal("1000.00");

  static final BigDecimal LARGEST_AMOUNT = new BigDecimal("250000.00");

  static final int SHORTEST_TERM_IN_MONTHS = 12;

  static final int LONGEST_TERM_IN_MONTHS = 120;

  static final int LONGEST_PURPOSE = 200;

  /** The name of the field with the number of the customer, in the problems the form gets back. */
  static final String CUSTOMER_NUMBER = "customerNumber";

  /** The name of the checkbox of "Call customer", in the problems the form gets back. */
  static final String CREDIT_CHECK_CONSENT = "creditCheckConsent";

  private static final Pattern FORMAT_OF_CUSTOMER_NUMBER = Pattern.compile("C-[0-9]{6}");

  private LoanRequestRules() {
  }

  /**
   * Finds everything wrong in the form.
   *
   * @param form What the advisor typed.
   * @return One problem per wrong field. Empty if the form is fine.
   */
  static List<Problem> problemsOf(
      final LoanRequestForm form) {

    final var problems = new ArrayList<Problem>();

    if (isBlank(form.customerNumber())) {
      problems.add(new Problem(CUSTOMER_NUMBER, "MISSING"));
    } else if (!FORMAT_OF_CUSTOMER_NUMBER
        .matcher(form.customerNumber())
        .matches()) {
      problems.add(new Problem(CUSTOMER_NUMBER, "WRONG_FORMAT"));
    }

    if (form.amount() == null) {
      problems.add(new Problem("amount", "MISSING"));
    } else if ((form.amount().compareTo(SMALLEST_AMOUNT) < 0) || (form.amount().compareTo(LARGEST_AMOUNT) > 0)) {
      problems.add(new Problem("amount", "OUT_OF_RANGE"));
    }

    if (form.termMonths() == null) {
      problems.add(new Problem("termMonths", "MISSING"));
    } else if ((form.termMonths() < SHORTEST_TERM_IN_MONTHS) || (form.termMonths() > LONGEST_TERM_IN_MONTHS)) {
      problems.add(new Problem("termMonths", "OUT_OF_RANGE"));
    }

    if (isBlank(form.purpose())) {
      problems.add(new Problem("purpose", "MISSING"));
    } else if (form.purpose().length() > LONGEST_PURPOSE) {
      problems.add(new Problem("purpose", "TOO_LONG"));
    }

    if ((form.documents() == null) || form.documents().isEmpty()) {
      problems.add(new Problem("documents", "MISSING"));
    } else if (form
        .documents()
        .stream()
        .anyMatch(document -> (document.documentType() == null) || isBlank(document.archiveReference()))) {
      problems.add(new Problem("documents", "INCOMPLETE"));
    }

    if (isBlank(form.requestedBy())) {
      problems.add(new Problem("requestedBy", "MISSING"));
    }

    return problems;

  }

  private static boolean isBlank(
      final String text) {

    return (text == null) || text.isBlank();

  }

}
