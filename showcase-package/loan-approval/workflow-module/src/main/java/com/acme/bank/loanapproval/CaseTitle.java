package com.acme.bank.loanapproval;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Map;

import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.DocumentType;

/**
 * The words the cockpit shows about a loan request, in English and in German. The cockpit picks
 * the language of the user.
 */
public final class CaseTitle {

  private static final Locale ENGLISH = Locale.ENGLISH;

  private static final Locale GERMAN = Locale.GERMANY;

  private static final DateTimeFormatter ENGLISH_DATE = DateTimeFormatter.ofPattern("d MMM yyyy", ENGLISH);

  private static final DateTimeFormatter GERMAN_DATE = DateTimeFormatter.ofPattern("dd.MM.yyyy", GERMAN);

  private CaseTitle() {
  }

  /**
   * The title of the case, for example "Loan request LR-2026-000123, Jane Roe, 25,000.00 EUR".
   *
   * @param loanRequest The loan request.
   * @return The title per language code.
   */
  static Map<String, String> of(
      final Aggregate loanRequest) {

    return Map.of(
        "en", "Loan request " + loanRequest.getLoanRequestNumber() + ", " + loanRequest.customerName() + ", "
            + amount(loanRequest.getAmount(), ENGLISH),
        "de", "Kreditantrag " + loanRequest.getLoanRequestNumber() + ", " + loanRequest.customerName() + ", "
            + amount(loanRequest.getAmount(), GERMAN));

  }

  /**
   * The title of the user task "Call customer", for example "Call Jane Roe about 25,000.00 EUR".
   *
   * @param loanRequest The loan request.
   * @return The title per language code.
   */
  static Map<String, String> callCustomer(
      final Aggregate loanRequest) {

    return Map.of(
        "en", "Call " + loanRequest.customerName() + " about " + amount(loanRequest.getAmount(), ENGLISH),
        "de", loanRequest.customerName() + " wegen " + amount(loanRequest.getAmount(), GERMAN) + " anrufen");

  }

  /**
   * The title of the user task "Call customer" after the customer was not reached, for example
   * "Call Jane Roe again, attempt 2".
   *
   * @param loanRequest The loan request.
   * @param attempts    How often the advisor called without reaching the customer so far.
   * @return The title per language code.
   */
  static Map<String, String> callCustomerAgain(
      final Aggregate loanRequest,
      final int attempts) {

    final var attempt = attempts + 1;
    return Map.of(
        "en", "Call " + loanRequest.customerName() + " again, attempt " + attempt,
        "de", loanRequest.customerName() + " erneut anrufen, Versuch " + attempt);

  }

  /**
   * The title of the user task "Check document", for example "Check the proof of income of Jane
   * Roe".
   *
   * @param loanRequest  The loan request.
   * @param documentType The kind of the document the task is about.
   * @return The title per language code.
   */
  static Map<String, String> checkDocument(
      final Aggregate loanRequest,
      final DocumentType documentType) {

    return Map.of(
        "en", "Check the " + english(documentType) + " of " + loanRequest.customerName(),
        "de", german(documentType) + " von " + loanRequest.customerName() + " prüfen");

  }

  /**
   * The title of the user task "Check contract", for example "Check the signed contract of Jane
   * Roe".
   *
   * @param loanRequest The loan request.
   * @return The title per language code.
   */
  static Map<String, String> checkContract(
      final Aggregate loanRequest) {

    return Map.of(
        "en", "Check the signed contract of " + loanRequest.customerName(),
        "de", "Unterschriebenen Vertrag von " + loanRequest.customerName() + " prüfen");

  }

  /**
   * The title of the user task "Assess risk", for example "Assess the risk of 25,000.00 EUR for Jane Roe".
   *
   * @param loanRequest The loan request.
   * @return The title per language code.
   */
  static Map<String, String> assessRisk(
      final Aggregate loanRequest) {

    return Map.of(
        "en", "Assess the risk of " + amount(loanRequest.getAmount(), ENGLISH) + " for " + loanRequest.customerName(),
        "de", "Risiko von " + amount(loanRequest.getAmount(), GERMAN) + " für " + loanRequest.customerName()
            + " bewerten");

  }

  /**
   * The title of the user task "Approve loan", for example "Approve 25,000.00 EUR for Jane Roe by 24 Nov 2026".
   *
   * @param loanRequest The loan request.
   * @return The title per language code.
   */
  static Map<String, String> approveLoan(
      final Aggregate loanRequest) {

    final var promised = loanRequest.getPromisedAnswerDate();
    return Map.of(
        "en", "Approve " + amount(loanRequest.getAmount(), ENGLISH) + " for " + loanRequest.customerName() + " by "
            + promised.format(ENGLISH_DATE),
        "de", amount(loanRequest.getAmount(), GERMAN) + " für " + loanRequest.customerName() + " bis "
            + promised.format(GERMAN_DATE) + " genehmigen");

  }

  private static String english(
      final DocumentType documentType) {

    return switch (documentType) {
      case IDENTITY_DOCUMENT -> "identity document";
      case PROOF_OF_INCOME -> "proof of income";
      case BANK_STATEMENTS -> "bank statements";
      case COLLATERAL_DOCUMENT -> "collateral document";
    };

  }

  private static String german(
      final DocumentType documentType) {

    return switch (documentType) {
      case IDENTITY_DOCUMENT -> "Ausweisdokument";
      case PROOF_OF_INCOME -> "Einkommensnachweis";
      case BANK_STATEMENTS -> "Kontoauszüge";
      case COLLATERAL_DOCUMENT -> "Sicherheitenunterlage";
    };

  }

  /**
   * An amount with thousands separator and two decimals, as the language writes it.
   *
   * @param amount The amount in EUR.
   * @return The amount per language code, for example "25,000.00 EUR" and "25.000,00 EUR".
   */
  public static Map<String, Object> amountPerLanguage(
      final BigDecimal amount) {

    return Map.of("en", amount(amount, ENGLISH), "de", amount(amount, GERMAN));

  }

  private static String amount(
      final BigDecimal amount,
      final Locale language) {

    final var format = NumberFormat.getNumberInstance(language);
    format.setMinimumFractionDigits(2);
    format.setMaximumFractionDigits(2);
    return format.format(amount) + " EUR";

  }

}
