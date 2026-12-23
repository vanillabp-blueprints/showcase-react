package com.acme.bank.loanapproval;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import org.camunda.bpm.engine.ProcessEngine;
import org.camunda.bpm.engine.variable.Variables;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;

import com.acme.bank.loanapproval.StoredLoanRequests.StoredTask;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.RiskClass;

import io.vanillabp.cockpit.gui.api.v1.client.OfficialWorkflowlistApi;

@DisplayName("The risk class is decided by a decision table and a LOW loan goes on without assessment")
class RiskClassIT extends ScenarioTest {

  /** The decision of the table, as the model names it. */
  private static final String DECISION = "risk_class";

  /** The ranges of the table in 5.3: the lowest and the highest score of each row. */
  private static final int[][] SCORE_ROWS = {{750, 1000}, {600, 749}, {400, 599}, {0, 399}};

  /** The ranges of the table in 5.3: the smallest and the largest amount of each column. */
  private static final String[][] AMOUNT_COLUMNS = {
      {"0.01", "9999.99"}, {"10000.00", "99999.99"}, {"100000.00", "1000000.00"}};

  /** The table of 5.3, row by row, column by column. */
  private static final RiskClass[][] TABLE = {
      {RiskClass.LOW, RiskClass.LOW, RiskClass.MEDIUM},
      {RiskClass.LOW, RiskClass.MEDIUM, RiskClass.HIGH},
      {RiskClass.MEDIUM, RiskClass.HIGH, RiskClass.HIGH},
      {RiskClass.REJECT, RiskClass.REJECT, RiskClass.REJECT}};

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private OfficialWorkflowlistApi cockpit;

  @Autowired
  private PlatformTransactionManager transactionManager;

  @Autowired
  private ProcessEngine engine;

  private StoredLoanRequests stored;

  @BeforeEach
  void readStoredLoanRequests() {

    stored = new StoredLoanRequests(loanRequests, transactionManager);

  }

  /** Every cell of the table at both edges of its score range and both edges of its amount range. */
  static Stream<Arguments> everyCellAtItsEdges() {

    final var cells = new java.util.ArrayList<Arguments>();
    for (var row = 0; row < SCORE_ROWS.length; row++) {
      for (var column = 0; column < AMOUNT_COLUMNS.length; column++) {
        for (final var score : SCORE_ROWS[row]) {
          for (final var amount : AMOUNT_COLUMNS[column]) {
            cells.add(Arguments.of(score, amount, TABLE[row][column]));
          }
        }
      }
    }
    return cells.stream();

  }

  /** The adapter prefixes the identifiers of the module in the engine, so the key is looked up by its end. */
  private String keyInTheEngine() {

    return engine
        .getRepositoryService()
        .createDecisionDefinitionQuery()
        .list()
        .stream()
        .map(definition -> definition.getKey())
        .filter(key -> key.endsWith(DECISION))
        .findFirst()
        .orElseThrow(() -> new AssertionError("The table '" + DECISION + "' is not deployed"));

  }

  private RiskClass decide(
      final Object score,
      final Object amount) {

    final var result = engine
        .getDecisionService()
        .evaluateDecisionTableByKey(keyInTheEngine())
        .variables(Variables
            .createVariables()
            .putValue("score", score)
            .putValue("amountInEuro", amount))
        .evaluate()
        .getSingleEntry();
    return RiskClass.valueOf((String) result);

  }

  @ParameterizedTest(name = "AC-16 score {0} and amount {1} give the risk class {2}")
  @MethodSource("everyCellAtItsEdges")
  void everyCellOfTheTableGivesTheRiskClassItShows(
      final int score,
      final String amount,
      final RiskClass expected) {

    assertThat(decide(score, new BigDecimal(amount).doubleValue())).isEqualTo(expected);

  }

  @Test
  @DisplayName("AC-16 every score from 0 to 1000 gets a risk class, whatever the amount")
  void everyScoreGetsARiskClass() {

    for (var score = 0; score <= 1000; score++) {
      for (final var amount : List.of(0.01, 9999.99, 10000.00, 99999.99, 100000.00, 250000.00)) {
        assertThat(decide(score, amount)).as("score %d, amount %s", score, amount).isNotNull();
      }
    }

  }

  @Test
  @DisplayName("AC-16 a loan request without a score is decided as REJECT, which commits to nothing")
  void aLoanRequestWithoutScoreIsRejected() {

    final var withoutScore = Aggregate
        .builder()
        .amount(new BigDecimal("4000.00"))
        .build();

    assertThat(decide(withoutScore.getScore(), withoutScore.getAmountInEuro())).isEqualTo(RiskClass.REJECT);

  }

  @Test
  @DisplayName("AC-18 a LOW loan has no assessment and no approval: the case goes on to wait for the interest rates")
  void aLowLoanGoesOnWithoutAssessmentAndApproval() {

    final var number = new LoanRequestsWithCompleteDocuments(stored, PORT).of("C-100001");

    final var loanRequest = awaitAggregate(loanRequests, number,
        found -> found.getStatus() == LoanRequestStatus.WAITING_FOR_INTEREST_RATES);

    assertThat(loanRequest.getRiskClass()).isEqualTo(RiskClass.LOW);
    assertThat(loanRequest.getCreditScore()).isEqualTo(820);
    assertThat(stored.tasksOf(number))
        .as("only the call and the two document checks: no Assess risk, no Approve loan")
        .hasSize(3)
        .noneMatch(StoredTask::open);

  }

  @Test
  @DisplayName("AC-16 the score of the agency and the amount of the loan decide: 680 and 4,000.00 give LOW")
  void aScoreOf680AndSmallAmountIsLow() {

    final var number = new LoanRequestsWithCompleteDocuments(stored, PORT).of("C-100002");

    assertThat(awaitAggregate(loanRequests, number, found -> found.getRiskClass() != null).getRiskClass())
        .isEqualTo(RiskClass.LOW);

  }

  @Test
  @DisplayName("AC-16 a score of 520 and 4,000.00 give MEDIUM, which leaves the LOW path")
  void aScoreOf520AndSmallAmountIsMedium() {

    final var number = new LoanRequestsWithCompleteDocuments(stored, PORT).of("C-100007");

    final var loanRequest = awaitAggregate(loanRequests, number, found -> found.getRiskClass() != null);

    assertThat(loanRequest.getRiskClass()).isEqualTo(RiskClass.MEDIUM);

  }

  @Test
  @DisplayName("AC-16 a score of 350 gives REJECT, which is the default flow of the gateway")
  void aScoreOf350IsRejected() {

    final var number = new LoanRequestsWithCompleteDocuments(stored, PORT).of("C-100006");

    assertThat(awaitAggregate(loanRequests, number, found -> found.getRiskClass() != null).getRiskClass())
        .isEqualTo(RiskClass.REJECT);

  }

  @Test
  @DisplayName("AC-16 the cockpit shows the risk class in both languages once it is known, and not before")
  void theCockpitShowsTheRiskClassOnceItIsKnown() {

    final var number = new LoanRequestsWithCompleteDocuments(stored, PORT).of("C-100001");

    final var shown = CockpitCases.awaitCase(cockpit, number, workflow -> workflow
        .getDetails()
        .containsKey("riskClass"));

    assertThat(shown.getDetails()).containsEntry("riskClass", Map.of("en", "Low", "de", "Niedrig"));

    final var waiting = new LoanRequestsWithCompleteDocuments(stored, PORT).of("C-100005");
    final var notDecided = CockpitCases.awaitCase(cockpit, waiting, workflow -> workflow
        .getDetails()
        .get("status")
        .toString()
        .contains("Credit check"));
    assertThat(notDecided.getDetails()).doesNotContainKey("riskClass");

  }

}
