package com.acme.bank.loanapproval.partner;

import java.util.Optional;
import java.util.regex.Pattern;

/**
 * The bank's reference of a request to a partner bank, for example {@code LR-2026-000123-PB-NORTH}.
 * It is the number of the loan request and the id of the partner bank, so an answer finds the loan
 * request without the reference of the partner bank, which the loan request may not have stored yet
 * when the partner bank answers.
 */
public final class PartnerRequestReference {

  private static final Pattern FORMAT = Pattern.compile("(LR-\\d{4}-\\d{6})-(PB-[A-Z0-9]+)");

  private PartnerRequestReference() {
  }

  /**
   * The reference of the request to a partner bank.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param partnerBankId     The partner bank, for example {@code PB-NORTH}.
   * @return The reference.
   */
  public static String of(
      final String loanRequestNumber,
      final String partnerBankId) {

    return loanRequestNumber + "-" + partnerBankId;

  }

  /**
   * The loan request a reference belongs to.
   *
   * @param requestReference A reference an answer names.
   * @return The number of the loan request, or empty if the reference is no reference of the bank.
   */
  public static Optional<String> loanRequestNumberOf(
      final String requestReference) {

    final var matcher = FORMAT.matcher(requestReference == null ? "" : requestReference);
    return matcher.matches()
        ? Optional.of(matcher.group(1))
        : Optional.empty();

  }

}
