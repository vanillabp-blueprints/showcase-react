package com.acme.bank.loanapproval.overdraft;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

import com.acme.bank.externalsystems.corebanking.Customer;
import com.acme.bank.loanapproval.LoanRequestRefusedException.Problem;

/**
 * What the bank accepts in an overdraft request, and how a share of the requested limit becomes
 * the granted limit. The share itself is decided by the decision table "Determine overdraft limit",
 * which the business changes; the steps around it are rules of the business.
 */
public final class OverdraftLimitRules {

  public static final BigDecimal SMALLEST_REQUEST = new BigDecimal("500.00");

  public static final BigDecimal LARGEST_REQUEST = new BigDecimal("10000.00");

  /** The requested limit goes in steps of this many euro, and a granted limit is rounded down to it. */
  public static final BigDecimal STEP = new BigDecimal("100");

  /** A granted limit below this many euro is no limit: the request is rejected. */
  public static final BigDecimal SMALLEST_GRANTED = new BigDecimal("200.00");

  /** The name of the field with the number of the customer, in the problems the form gets back. */
  public static final String CUSTOMER_NUMBER = "customerNumber";

  /** The name of the field with the current account, in the problems the form gets back. */
  public static final String CURRENT_ACCOUNT = "currentAccount";

  /** The name of the field with the requested limit, in the problems the form gets back. */
  public static final String REQUESTED_LIMIT = "requestedLimit";

  private static final Pattern FORMAT_OF_CUSTOMER_NUMBER = Pattern.compile("C-[0-9]{6}");

  private static final BigDecimal HUNDRED = new BigDecimal("100");

  private OverdraftLimitRules() {
  }

  /**
   * The limit which is granted for a share of the requested limit, rounded down to full steps.
   * Example: 1,500 EUR requested and 50 percent is 750 EUR, rounded down 700 EUR.
   *
   * @param requestedLimit The limit the customer asked for, in EUR.
   * @param sharePercent   The share the decision table gave, from 0 to 100.
   * @return The limit in EUR with two decimals. It may be below the smallest limit the bank grants.
   */
  public static BigDecimal grantedLimit(
      final BigDecimal requestedLimit,
      final int sharePercent) {

    return requestedLimit
        .multiply(BigDecimal.valueOf(sharePercent))
        .divide(HUNDRED, 10, RoundingMode.DOWN)
        .divide(STEP, 0, RoundingMode.DOWN)
        .multiply(STEP)
        .setScale(2, RoundingMode.UNNECESSARY);

  }

  /**
   * Whether a limit is enough to be granted.
   *
   * @param limit The limit in EUR.
   * @return True from 200 EUR on.
   */
  public static boolean isGranted(
      final BigDecimal limit) {

    return limit.compareTo(SMALLEST_GRANTED) >= 0;

  }

  /**
   * Finds everything wrong in the form which does not need core banking: the format of the
   * customer number, the account being given, and the limit being in range and in steps.
   *
   * @param form What the advisor typed.
   * @return One problem per wrong field. Empty if the form is fine so far.
   */
  static List<Problem> problemsOf(
      final OverdraftForm form) {

    final var problems = new ArrayList<Problem>();

    if (isBlank(form.customerNumber())) {
      problems.add(new Problem(CUSTOMER_NUMBER, "MISSING"));
    } else if (!FORMAT_OF_CUSTOMER_NUMBER
        .matcher(form.customerNumber())
        .matches()) {
      problems.add(new Problem(CUSTOMER_NUMBER, "WRONG_FORMAT"));
    }

    if (isBlank(form.currentAccount())) {
      problems.add(new Problem(CURRENT_ACCOUNT, "MISSING"));
    }

    if (form.requestedLimit() == null) {
      problems.add(new Problem(REQUESTED_LIMIT, "MISSING"));
    } else if ((form.requestedLimit().compareTo(SMALLEST_REQUEST) < 0)
        || (form.requestedLimit().compareTo(LARGEST_REQUEST) > 0)) {
      problems.add(new Problem(REQUESTED_LIMIT, "OUT_OF_RANGE"));
    } else if (form
        .requestedLimit()
        .remainder(STEP)
        .signum() != 0) {
      problems.add(new Problem(REQUESTED_LIMIT, "NOT_IN_STEPS"));
    }

    if (isBlank(form.requestedBy())) {
      problems.add(new Problem("requestedBy", "MISSING"));
    }

    return problems;

  }

  /**
   * Whether the account is one of the current accounts of the customer.
   *
   * @param customer       The customer from core banking.
   * @param currentAccount The IBAN the advisor chose.
   * @return True if the customer has this account.
   */
  static boolean isAccountOf(
      final Customer customer,
      final String currentAccount) {

    return customer
        .currentAccounts()
        .contains(currentAccount);

  }

  private static boolean isBlank(
      final String text) {

    return (text == null) || text.isBlank();

  }

}
