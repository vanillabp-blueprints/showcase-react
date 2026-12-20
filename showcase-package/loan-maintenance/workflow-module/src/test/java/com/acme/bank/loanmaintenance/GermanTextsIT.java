package com.acme.bank.loanmaintenance;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import com.acme.bank.loanmaintenance.model.Aggregate;
import com.acme.bank.loanmaintenance.model.ReviewKind;
import com.acme.bank.loanmaintenance.model.ReviewStatus;
import com.acme.bank.loanmaintenance.model.ReviewedLoan;

@DisplayName("Everything of loan-maintenance is available in German")
class GermanTextsIT {

  @Test
  @DisplayName("AC-50 the case title of a portfolio review is the one of 11.2, scheduled and requested")
  void caseTitleOfAPortfolioReview() {

    final var scheduled = Aggregate.builder().reviewNumber("PR-2026-000007").kind(ReviewKind.SCHEDULED).build();
    final var requested = Aggregate.builder().reviewNumber("PR-2026-000008").kind(ReviewKind.REQUESTED).build();

    assertThat(PortfolioReviewTitle.of(scheduled)).containsExactlyInAnyOrderEntriesOf(Map.of(
        "en", "Portfolio review PR-2026-000007, scheduled",
        "de", "Portfolioprüfung PR-2026-000007, geplant"));
    assertThat(PortfolioReviewTitle.of(requested)).containsExactlyInAnyOrderEntriesOf(Map.of(
        "en", "Portfolio review PR-2026-000008, requested",
        "de", "Portfolioprüfung PR-2026-000008, angefordert"));

  }

  @Test
  @DisplayName("AC-50 the title of Assess loan at risk is the one of 11.2")
  void titleOfAssessLoanAtRisk() {

    final var loan = new ReviewedLoan();
    loan.setCustomerName("Jane Roe");
    loan.setOldScore(820);
    loan.setNewScore(480);

    assertThat(PortfolioReviewTitle.assessLoanAtRisk(loan)).containsExactlyInAnyOrderEntriesOf(Map.of(
        "en", "Score of Jane Roe fell from 820 to 480",
        "de", "Score von Jane Roe von 820 auf 480 gefallen"));

  }

  @ParameterizedTest
  @EnumSource(ReviewKind.class)
  @DisplayName("AC-50 every kind of review has an English and a German text")
  void everyKindIsInBothLanguages(
      final ReviewKind kind) {

    assertThat(kind.english()).isNotBlank();
    assertThat(kind.german()).isNotBlank().isNotEqualTo(kind.english());

  }

  @ParameterizedTest
  @EnumSource(ReviewStatus.class)
  @DisplayName("AC-50 every status of a review has an English and a German text")
  void everyStatusIsInBothLanguages(
      final ReviewStatus status) {

    assertThat(status.english()).isNotBlank();
    assertThat(status.german()).isNotBlank();

  }

  @Test
  @DisplayName("AC-50 no German text of the module calls the overdraft request anything but Überziehungsrahmen")
  void noGermanTextUsesAnotherWordForTheOverdraftRequest() throws IOException {

    final var wrongWord = Pattern.compile("\\p{L}*[Üü]berzieh\\p{L}*");
    final var wrong = new ArrayList<String>();
    try (Stream<Path> sources = Files.walk(Path.of("src/main"))) {
      for (final var source : sources.filter(Files::isRegularFile).toList()) {
        final var found = wrongWord.matcher(Files.readString(source));
        while (found.find()) {
          if (!found.group().equals("Überziehungsrahmen")) {
            wrong.add(source + ": " + found.group());
          }
        }
      }
    }

    assertThat(wrong).isEmpty();

  }

}
