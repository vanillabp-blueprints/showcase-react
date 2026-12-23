package com.acme.bank.loanmaintenance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Duration;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.acme.bank.audit.Change;
import com.acme.bank.loanmaintenance.api.client.model.StartPortfolioReviewInput;
import com.acme.bank.loanmaintenance.model.AggregateRepository;
import com.acme.bank.loanmaintenance.model.ReviewKind;
import com.acme.bank.loanmaintenance.model.ReviewStatus;
import com.acme.bank.loanmaintenance.model.ReviewedLoans;
import com.acme.bank.loanmaintenance.register.LoanRegisterEntries;
import com.acme.bank.loanmaintenance.review.ReviewChanges;

@DisplayName("Every change of a case is recorded and shown on the page")
class ChangesHistoryIT extends ScenarioTest {

  @Autowired
  private AggregateRepository reviews;

  @Autowired
  private ReviewedLoans reviewedLoans;

  @Autowired
  private LoanRegisterEntries register;

  @Autowired
  private ReviewChanges reviewChanges;

  /** A review which runs stops the next requested one, and a loan in the register would be reviewed. */
  @BeforeEach
  void noReviewRunsAndTheRegisterIsEmpty() {

    reviews
        .findAll()
        .stream()
        .filter(review -> review.getStatus() == ReviewStatus.RUNNING)
        .forEach(review -> {
          review.setStatus(ReviewStatus.FINISHED);
          reviews.save(review);
        });
    reviewedLoans.deleteAll();
    register.deleteAll();

  }

  @Test
  @DisplayName("AC-52 a review a risk manager started names the risk manager first and the system for what follows")
  void aRequestedReviewNamesTheRiskManager() {

    final var number = CockpitUsers
        .callingAs("grace", PORT)
        .startPortfolioReview(new StartPortfolioReviewInput("Quarterly check"))
        .reviewNumber();

    final var changes = await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(250))
        .until(() -> reviewChanges.of(number), found -> found
            .stream()
            .anyMatch(Change::bySystem));

    assertThat(changes.getFirst().by()).isEqualTo("grace");
    assertThat(changes.getFirst().at()).isNotNull();
    assertThat(changes.getFirst().fields())
        .anyMatch(field -> "reason".equals(field.field()) && "Quarterly check".equals(field.to().en()));
    assertThat(changes)
        .as("the review ends by the process, not by a person")
        .anyMatch(change -> change.bySystem()
            && change.fields().stream().anyMatch(field -> "status".equals(field.field())));

  }

  @Test
  @DisplayName("AC-52 a scheduled review and every step it causes are changes of the system")
  void aScheduledReviewIsDoneByTheSystem() {

    final var review = await()
        .atMost(SCHEDULER_TIMEOUT)
        .pollInterval(Duration.ofMillis(500))
        .until(() -> reviews
            .findAll()
            .stream()
            .filter(found -> found.getKind() == ReviewKind.SCHEDULED)
            .filter(found -> found.getStatus() == ReviewStatus.NOTHING_TO_REVIEW)
            .findFirst(), found -> found.isPresent())
        .orElseThrow();

    final var changes = reviewChanges.of(review.getReviewNumber());

    assertThat(changes).isNotEmpty();
    assertThat(changes)
        .as("nobody pressed a button")
        .allMatch(change -> change.bySystem() && change.by() == null);

  }

}
