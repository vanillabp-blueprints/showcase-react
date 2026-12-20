package com.acme.bank.loanapproval;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;

import com.acme.bank.audit.Value;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.CheckDecision;
import com.acme.bank.loanapproval.model.DocumentHandedIn;
import com.acme.bank.loanapproval.model.DocumentType;
import com.acme.bank.loanapproval.model.PartnerAnswerStatus;
import com.acme.bank.loanapproval.model.PartnerBankAnswer;

/**
 * What a reader of the case page sees of a state of a loan request, in the order of the page. The
 * history compares two states by these values, so a value which is not here can change without
 * the history showing it: the drafts of a task and the counters are not for a reader.
 */
final class LoanRequestChanges {

  private LoanRequestChanges() {
  }

  /**
   * The values of a state of a loan request which a reader sees.
   *
   * @param loanRequest The state.
   * @return The values by name, in the order of the page, without the ones which are not set.
   */
  static Map<String, Value> describe(
      final Aggregate loanRequest) {

    final var values = new LinkedHashMap<String, Value>();
    if (loanRequest.getStatus() != null) {
      values.put("status", new Value(loanRequest.getStatus().english(), loanRequest.getStatus().german()));
    }
    put(values, "advisor", loanRequest.getAdvisor());
    put(values, "customerNumber", loanRequest.getCustomerNumber());
    put(values, "customerName", name(loanRequest));
    put(values, "customerPhone", loanRequest.getCustomerPhone());
    put(values, "amount", loanRequest.getAmount());
    put(values, "termMonths", loanRequest.getTermMonths());
    put(values, "purpose", loanRequest.getPurpose());
    put(values, "promisedAnswerDate", loanRequest.getPromisedAnswerDate());
    values.put("documents", documents(loanRequest));
    put(values, "creditScore", loanRequest.getCreditScore());
    if (loanRequest.getRiskClass() != null) {
      values.put("riskClass", new Value(loanRequest.getRiskClass().english(), loanRequest.getRiskClass().german()));
    }
    put(values, "approvalGranted", loanRequest.getApprovalGranted());
    values.put("partnerAnswers", partnerAnswers(loanRequest));
    put(values, "interestRatePercent", loanRequest.getInterestRatePercent());
    put(values, "monthlyInstalment", loanRequest.getMonthlyInstalment());
    put(values, "contractSignedAt", loanRequest.getContractSignedAt());
    put(values, "withdrawalPeriodEndsAt", loanRequest.getWithdrawalPeriodEndsAt());
    put(values, "withdrawalReason", loanRequest.getWithdrawalReason());
    put(values, "withdrawnBy", loanRequest.getWithdrawnBy());
    put(values, "loanAccountNumber", loanRequest.getLoanAccountNumber());
    put(values, "paidOutAt", loanRequest.getPaidOutAt());
    return values;

  }

  private static void put(
      final Map<String, Value> values,
      final String name,
      final Object value) {

    final var text = Value.same(value);
    if (text != null) {
      values.put(name, text);
    }

  }

  private static String name(
      final Aggregate loanRequest) {

    return (loanRequest.getCustomerFirstName() == null)
        ? null
        : loanRequest.getCustomerFirstName() + " " + loanRequest.getCustomerLastName();

  }

  private static Value documents(
      final Aggregate loanRequest) {

    return new Value(
        loanRequest
            .getDocuments()
            .stream()
            .map(document -> document(document, true))
            .sorted()
            .collect(Collectors.joining("; ")),
        loanRequest
            .getDocuments()
            .stream()
            .map(document -> document(document, false))
            .sorted()
            .collect(Collectors.joining("; ")));

  }

  private static String document(
      final DocumentHandedIn document,
      final boolean english) {

    final var type = english ? english(document.documentType()) : german(document.documentType());
    final var state = (document.decision() == null)
        ? (english ? "not checked" : "ungeprüft")
        : (document.decision() == CheckDecision.ACCEPT)
            ? (english ? "accepted" : "akzeptiert")
            : (english ? "rejected" : "abgelehnt");
    return type + " " + document.archiveReference() + " (" + state + ")";

  }

  private static String english(
      final DocumentType type) {

    return switch (type) {
      case IDENTITY_DOCUMENT -> "Identity document";
      case PROOF_OF_INCOME -> "Proof of income";
      case BANK_STATEMENTS -> "Bank statements";
      case COLLATERAL_DOCUMENT -> "Collateral document";
    };

  }

  private static String german(
      final DocumentType type) {

    return switch (type) {
      case IDENTITY_DOCUMENT -> "Ausweis";
      case PROOF_OF_INCOME -> "Einkommensnachweis";
      case BANK_STATEMENTS -> "Kontoauszüge";
      case COLLATERAL_DOCUMENT -> "Sicherheitenunterlage";
    };

  }

  private static Value partnerAnswers(
      final Aggregate loanRequest) {

    final var answers = loanRequest
        .getPartnerAnswers()
        .values()
        .stream()
        .sorted(java.util.Comparator.comparing(PartnerBankAnswer::getPartnerBankId))
        .toList();
    return new Value(
        answers
            .stream()
            .map(answer -> answer.getPartnerBankId() + " (" + answer(answer.getStatus(), true) + ")")
            .collect(Collectors.joining("; ")),
        answers
            .stream()
            .map(answer -> answer.getPartnerBankId() + " (" + answer(answer.getStatus(), false) + ")")
            .collect(Collectors.joining("; ")));

  }

  private static String answer(
      final PartnerAnswerStatus status,
      final boolean english) {

    return switch (status) {
      case ASKED -> english ? "asked" : "angefragt";
      case OFFERED -> english ? "offered" : "Angebot";
      case REFUSED -> english ? "refused" : "abgelehnt";
      case MISSING -> english ? "no answer" : "keine Antwort";
    };

  }

}
