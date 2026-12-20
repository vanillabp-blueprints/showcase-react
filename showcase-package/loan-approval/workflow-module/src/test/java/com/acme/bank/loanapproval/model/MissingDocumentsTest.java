package com.acme.bank.loanapproval.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.acme.bank.loanapproval.model.usertask.CheckDocumentTaskData;

@DisplayName("What the customer is asked for when documents are missing, and what a new round checks")
class MissingDocumentsTest {

  private static final DocumentHandedIn IDENTITY = new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "A-1");

  private static final DocumentHandedIn INCOME = new DocumentHandedIn(DocumentType.PROOF_OF_INCOME, "A-2");

  private static Aggregate loanOf(
      final String amount,
      final DocumentHandedIn... documents) {

    return Aggregate
        .builder()
        .amount(new BigDecimal(amount))
        .documents(new ArrayList<>(List.of(documents)))
        .build();

  }

  private static CheckDocumentTaskData rejected(
      final DocumentHandedIn document,
      final RejectionReason reason) {

    return CheckDocumentTaskData
        .empty(document.archiveReference(), document.documentType())
        .decided(CheckDecision.REJECT, reason, "note");

  }

  private static CheckDocumentTaskData accepted(
      final DocumentHandedIn document) {

    return CheckDocumentTaskData
        .empty(document.archiveReference(), document.documentType())
        .decided(CheckDecision.ACCEPT, null, null);

  }

  @Test
  @DisplayName("AC-09 a rejected document is asked for again with its reason")
  void aRejectedDocumentIsToBeReplaced() {

    final var loan = loanOf("5000.00", IDENTITY, INCOME);
    loan.takeCheckResults(Map.of("A-1", accepted(IDENTITY), "A-2", rejected(INCOME, RejectionReason.EXPIRED)));

    assertThat(loan.rejectedDocumentsToReplace())
        .singleElement()
        .satisfies(document -> {
          assertThat(document.archiveReference()).isEqualTo("A-2");
          assertThat(document.reason()).isEqualTo(RejectionReason.EXPIRED);
        });
    assertThat(loan.missingDocumentTypes()).containsExactly(DocumentType.PROOF_OF_INCOME);

  }

  @Test
  @DisplayName("AC-10 a type which has an accepted document needs no replacement, and only the new documents are unchecked")
  void aReplacementAcceptedClosesTheGap() {

    final var loan = loanOf("5000.00", IDENTITY, INCOME);
    loan.takeCheckResults(Map.of("A-1", accepted(IDENTITY), "A-2", rejected(INCOME, RejectionReason.UNREADABLE)));
    final var newIncome = new DocumentHandedIn(DocumentType.PROOF_OF_INCOME, "A-3");

    loan.registerDocuments(List.of(newIncome));

    assertThat(loan.getDocumentsToCheck()).containsExactly("A-3");
    assertThat(loan.isDocumentsAccepted()).as("a result of the round before does not count").isFalse();
    loan.takeCheckResults(Map.of("A-3", accepted(newIncome)));
    assertThat(loan.isDocumentsAccepted()).isTrue();
    assertThat(loan.rejectedDocumentsToReplace()).as("the replacement is accepted").isEmpty();
    assertThat(loan.getDocumentCheckRounds()).isEqualTo(2);

  }

  @Test
  @DisplayName("AC-11 a loan request is closed after the deadline: it is no longer open")
  void aLoanRequestWhichIsIncompleteIsNotOpen() {

    final var loan = loanOf("5000.00", IDENTITY);
    loan.setStatus(LoanRequestStatus.WAITING_FOR_DOCUMENTS);
    assertThat(loan.isOpen()).isTrue();

    loan.setStatus(LoanRequestStatus.INCOMPLETE);

    assertThat(loan.isOpen()).isFalse();
    assertThat(loan.getDocumentsDeadline()).as("no deadline before the letter").isNull();

  }

}
