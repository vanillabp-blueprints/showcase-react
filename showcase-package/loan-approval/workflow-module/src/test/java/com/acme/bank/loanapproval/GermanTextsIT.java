package com.acme.bank.loanapproval;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;

import com.acme.bank.loanapproval.api.client.model.DocumentHandedIn;
import com.acme.bank.loanapproval.api.client.model.DocumentType;
import com.acme.bank.loanapproval.api.client.model.LoanRequest;
import com.acme.bank.loanapproval.creditcheck.Asker;
import com.acme.bank.loanapproval.creditcheck.CreditCheckStatus;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.RiskClass;
import com.acme.bank.loanapproval.overdraft.OverdraftStatus;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("Everything of loan-approval is available in German")
class GermanTextsIT extends ScenarioTest {

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  private static Aggregate janeRoe() {

    return Aggregate
        .builder()
        .loanRequestNumber("LR-2026-000123")
        .customerFirstName("Jane")
        .customerLastName("Roe")
        .amount(new BigDecimal("25000.00"))
        .promisedAnswerDate(LocalDate.of(2026, 11, 24))
        .build();

  }

  @Test
  @DisplayName("AC-50 the task titles are the ones of the table of 11.2, in English and in German")
  void taskTitlesAreTheOnesOfTheTable() {

    final var jane = janeRoe();

    assertThat(CaseTitle.of(jane)).containsExactlyInAnyOrderEntriesOf(Map.of(
        "en", "Loan request LR-2026-000123, Jane Roe, 25,000.00 EUR",
        "de", "Kreditantrag LR-2026-000123, Jane Roe, 25.000,00 EUR"));
    assertThat(CaseTitle.callCustomer(jane)).containsExactlyInAnyOrderEntriesOf(Map.of(
        "en", "Call Jane Roe about 25,000.00 EUR",
        "de", "Jane Roe wegen 25.000,00 EUR anrufen"));
    assertThat(CaseTitle.callCustomerAgain(jane, 1)).containsExactlyInAnyOrderEntriesOf(Map.of(
        "en", "Call Jane Roe again, attempt 2",
        "de", "Jane Roe erneut anrufen, Versuch 2"));
    assertThat(CaseTitle.checkDocument(jane, com.acme.bank.loanapproval.model.DocumentType.PROOF_OF_INCOME))
        .containsExactlyInAnyOrderEntriesOf(Map.of(
            "en", "Check the proof of income of Jane Roe",
            "de", "Einkommensnachweis von Jane Roe prüfen"));
    assertThat(CaseTitle.assessRisk(jane)).containsExactlyInAnyOrderEntriesOf(Map.of(
        "en", "Assess the risk of 25,000.00 EUR for Jane Roe",
        "de", "Risiko von 25.000,00 EUR für Jane Roe bewerten"));
    assertThat(CaseTitle.approveLoan(jane)).containsExactlyInAnyOrderEntriesOf(Map.of(
        "en", "Approve 25,000.00 EUR for Jane Roe by 24 Nov 2026",
        "de", "25.000,00 EUR für Jane Roe bis 24.11.2026 genehmigen"));
    assertThat(CaseTitle.checkContract(jane)).containsExactlyInAnyOrderEntriesOf(Map.of(
        "en", "Check the signed contract of Jane Roe",
        "de", "Unterschriebenen Vertrag von Jane Roe prüfen"));

  }

  @ParameterizedTest
  @EnumSource(com.acme.bank.loanapproval.model.DocumentType.class)
  @DisplayName("AC-50 every document type has a German name in the title of Check document")
  void everyDocumentTypeHasAGermanName(
      final com.acme.bank.loanapproval.model.DocumentType type) {

    final var title = CaseTitle.checkDocument(janeRoe(), type);

    assertThat(title.get("de")).endsWith(" von Jane Roe prüfen");
    assertThat(title.get("de")).isNotEqualTo(title.get("en"));
    assertThat(title.get("en")).startsWith("Check the ").endsWith(" of Jane Roe");

  }

  @ParameterizedTest
  @EnumSource(LoanRequestStatus.class)
  @DisplayName("AC-50 every status of a loan request has an English and a German text")
  void everyLoanRequestStatusIsInBothLanguages(
      final LoanRequestStatus status) {

    assertThat(status.english()).isNotBlank();
    assertThat(status.german()).isNotBlank().isNotEqualTo(status.english());

  }

  @ParameterizedTest
  @EnumSource(CreditCheckStatus.class)
  @DisplayName("AC-50 every status of a credit check has an English and a German text")
  void everyCreditCheckStatusIsInBothLanguages(
      final CreditCheckStatus status) {

    assertThat(status.english()).isNotBlank();
    assertThat(status.german()).isNotBlank().isNotEqualTo(status.english());

  }

  @ParameterizedTest
  @EnumSource(OverdraftStatus.class)
  @DisplayName("AC-50 every status of an overdraft request has an English and a German text")
  void everyOverdraftStatusIsInBothLanguages(
      final OverdraftStatus status) {

    assertThat(status.english()).isNotBlank();
    assertThat(status.german()).isNotBlank();

  }

  @ParameterizedTest
  @EnumSource(RiskClass.class)
  @DisplayName("AC-50 every risk class has an English and a German text")
  void everyRiskClassIsInBothLanguages(
      final RiskClass riskClass) {

    assertThat(riskClass.english()).isNotBlank();
    assertThat(riskClass.german()).isNotBlank().isNotEqualTo(riskClass.english());

  }

  @ParameterizedTest
  @EnumSource(Asker.class)
  @DisplayName("AC-50 every kind of asking case has an English and a German name")
  void everyAskerIsInBothLanguages(
      final Asker asker) {

    assertThat(asker.english()).isNotBlank();
    assertThat(asker.german()).isNotBlank().isNotEqualTo(asker.english());

  }

  @Test
  @DisplayName("AC-50 a credit check names the overdraft request Überziehungsrahmen in German")
  void creditCheckNamesTheOverdraftRequestUeberziehungsrahmen() {

    assertThat(Asker.OVERDRAFT_REQUEST.german()).isEqualTo("Überziehungsrahmen");
    assertThat(Asker.LOAN_REQUEST.german()).isEqualTo("Kreditantrag");

  }

  @Test
  @DisplayName("AC-50 no German text of the module calls the overdraft request anything but Überziehungsrahmen")
  void noGermanTextUsesAnotherWordForTheOverdraftRequest() throws IOException {

    final var wrongWord = Pattern.compile("\\p{L}*[Üü]berzieh\\p{L}*");
    final var wrong = new java.util.ArrayList<String>();
    try (Stream<Path> sources = Files.walk(Path.of("src/main"))) {
      for (final var source : sources
          .filter(Files::isRegularFile)
          .toList()) {
        final var text = Files.readString(source);
        final var found = wrongWord.matcher(text);
        while (found.find()) {
          if (!found.group().equals("Überziehungsrahmen")) {
            wrong.add(source + ": " + found.group());
          }
        }
      }
    }

    assertThat(wrong).isEmpty();

  }

  @Test
  @DisplayName("AC-50 the cockpit gets the title and the status of a case in German, for a customer who prefers German")
  void cockpitGetsTitleAndStatusInGerman() {

    final var module = CockpitUsers.callingAs("alice", PORT);

    final var requested = module.requestLoan(new LoanRequest(
        "alice",
        "C-100002",
        new BigDecimal("5000.00"),
        24,
        "A new bicycle",
        List.of(new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-1002"))));

    final var shown = CockpitCases.awaitCase(cockpit, requested.loanRequestNumber(), workflow -> true);
    assertThat(shown.getTitle())
        .containsEntry("de", "Kreditantrag " + requested.loanRequestNumber() + ", John Signing, 5.000,00 EUR");
    assertThat(shown.getDetails())
        .containsEntry("amount", Map.of("en", "5,000.00 EUR", "de", "5.000,00 EUR"));
    assertThat(shown.getDetails().get("status")).isInstanceOf(Map.class);
    assertThat(new java.util.TreeSet<Object>(((Map<?, ?>) shown.getDetails().get("status")).keySet())).containsExactly("de", "en");

  }

}
