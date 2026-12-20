package com.acme.bank.loanapproval.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.acme.bank.loanapproval.model.usertask.CheckDocumentTaskData;

@DisplayName("The rules of the document check")
class DocumentCheckTest {

  private static final DocumentHandedIn IDENTITY = new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "A-1");

  private static final DocumentHandedIn INCOME = new DocumentHandedIn(DocumentType.PROOF_OF_INCOME, "A-2");

  private static final DocumentHandedIn STATEMENTS = new DocumentHandedIn(DocumentType.BANK_STATEMENTS, "A-3");

  private static Aggregate loanOf(
      final String amount,
      final DocumentHandedIn... documents) {

    return Aggregate
        .builder()
        .amount(new BigDecimal(amount))
        .documents(new ArrayList<>(List.of(documents)))
        .build();

  }

  private static CheckDocumentTaskData accepted(
      final DocumentHandedIn document) {

    return CheckDocumentTaskData
        .empty(document.archiveReference(), document.documentType())
        .decided(CheckDecision.ACCEPT, null, null);

  }

  @ParameterizedTest(name = "AC-12 a loan of {0} EUR needs {1}")
  @CsvSource(delimiter = '|', value = {
      "1000.00|IDENTITY_DOCUMENT PROOF_OF_INCOME",
      "9999.99|IDENTITY_DOCUMENT PROOF_OF_INCOME",
      "10000.00|IDENTITY_DOCUMENT PROOF_OF_INCOME BANK_STATEMENTS",
      "99999.99|IDENTITY_DOCUMENT PROOF_OF_INCOME BANK_STATEMENTS",
      "100000.00|IDENTITY_DOCUMENT PROOF_OF_INCOME BANK_STATEMENTS COLLATERAL_DOCUMENT" })
  void theAmountDecidesWhichDocumentTypesAreRequired(
      final String amount,
      final String required) {

    assertThat(RequiredDocuments.forAmount(new BigDecimal(amount)))
        .extracting(DocumentType::name)
        .containsExactly(required.split(" "));

  }

  @Test
  @DisplayName("AC-08 only the documents nobody checked yet get a task")
  void onlyUncheckedDocumentsAreChecked() {

    final var loan = loanOf("25000.00", IDENTITY.checkedAs(CheckDecision.ACCEPT, null, null), INCOME, STATEMENTS);

    assertThat(loan.getDocumentsToCheck()).containsExactly("A-2", "A-3");

  }

  @Test
  @DisplayName("AC-12 a missing required type keeps the documents incomplete although everything handed in is accepted")
  void aMissingTypeKeepsTheDocumentsIncomplete() {

    final var loan = loanOf("25000.00", IDENTITY, INCOME);

    loan.takeCheckResults(Map.of("A-1", accepted(IDENTITY), "A-2", accepted(INCOME)));

    assertThat(loan.isDocumentsAccepted()).isFalse();
    assertThat(loan.missingDocumentTypes()).containsExactly(DocumentType.BANK_STATEMENTS);
    assertThat(loan.getDocumentsToCheck()).isEmpty();

  }

  @Test
  @DisplayName("AC-08 every required type accepted completes the documents")
  void everyRequiredTypeAcceptedCompletesTheDocuments() {

    final var loan = loanOf("25000.00", IDENTITY, INCOME, STATEMENTS);

    loan.takeCheckResults(Map.of("A-1", accepted(IDENTITY), "A-2", accepted(INCOME), "A-3", accepted(STATEMENTS)));

    assertThat(loan.isDocumentsAccepted()).isTrue();
    assertThat(loan.missingDocumentTypes()).isEmpty();

  }

  @Test
  @DisplayName("AC-12 a document without a result counts as not accepted, and nothing computed means not accepted")
  void aDocumentWithoutAResultIsNotAccepted() {

    final var loan = loanOf("25000.00", IDENTITY, INCOME, STATEMENTS);
    assertThat(loan.isDocumentsAccepted()).as("nothing was checked").isFalse();

    loan.takeCheckResults(Map.of("A-1", accepted(IDENTITY), "A-2", accepted(INCOME)));

    assertThat(loan.isDocumentsAccepted()).isFalse();
    assertThat(loan.getDocumentsToCheck()).containsExactly("A-3");

  }

}
