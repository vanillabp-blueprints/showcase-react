package com.acme.bank.loanapproval.contract;

import java.util.Optional;
import java.util.regex.Pattern;

/**
 * The bank's reference of a contract, for example {@code LR-2026-000123-CONTRACT-1}. It is the
 * number of the loan request, so a report of the e-signature service finds the loan request
 * without the envelope id, which the loan request may not have stored yet when the service
 * reports.
 */
public final class ContractReference {

  private static final Pattern FORMAT = Pattern.compile("(LR-\\d{4}-\\d{6})-CONTRACT-\\d+");

  private ContractReference() {
  }

  /**
   * The reference of the contract of a loan request.
   *
   * @param loanRequestNumber The number of the loan request.
   * @return The reference of its first contract.
   */
  public static String of(
      final String loanRequestNumber) {

    return loanRequestNumber + "-CONTRACT-1";

  }

  /**
   * The loan request a contract reference belongs to.
   *
   * @param documentReference A reference the e-signature service names.
   * @return The number of the loan request, or empty if the reference is no reference of the bank.
   */
  public static Optional<String> loanRequestNumberOf(
      final String documentReference) {

    final var matcher = FORMAT.matcher(documentReference == null ? "" : documentReference);
    return matcher.matches()
        ? Optional.of(matcher.group(1))
        : Optional.empty();

  }

}
