package com.acme.bank.simulator.creditagency;

import java.util.Map;
import java.util.Optional;

import com.acme.bank.externalsystems.creditrating.api.server.model.InquiryPurpose;

/**
 * The scores the simulated credit agency gives the test customers of the business requirement
 * (section 13.2). The agency picks the score from the customer number and the purpose of the
 * inquiry.
 */
final class AgencyScores {

  /** The score of a customer the agency does not know by name. It is neither good nor bad. */
  private static final int UNKNOWN_CUSTOMER = 500;

  private static final Map<String, Integer> SCORES = Map.of(
      "C-100001", 820,
      "C-100002", 680,
      "C-100003", 700,
      "C-100004", 650,
      "C-100006", 350,
      "C-100007", 520,
      "C-100008", 790);

  private AgencyScores() {
  }

  /**
   * The score the agency reports.
   *
   * @param customerNumber The number of the customer.
   * @param purpose        Why the bank asks. Without a purpose the agency takes {@code NEW_CREDIT}.
   * @return The score, or empty if the agency never answers this customer.
   */
  static Optional<Integer> of(
      final String customerNumber,
      final InquiryPurpose purpose) {

    if ("C-100005".equals(customerNumber)) {
      return Optional.empty();
    }
    // A portfolio review finds that the loan of Jane Roe went bad.
    if ("C-100001".equals(customerNumber) && (purpose == InquiryPurpose.PORTFOLIO_MONITORING)) {
      return Optional.of(480);
    }
    return Optional.of(SCORES.getOrDefault(customerNumber, UNKNOWN_CUSTOMER));

  }

}
