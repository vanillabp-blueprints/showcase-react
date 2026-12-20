package com.acme.bank.loanmaintenance;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.acme.bank.loanmaintenance.api.server.LoanMaintenanceApi;
import com.acme.bank.loanmaintenance.api.server.model.AssessLoanAtRiskForm;
import com.acme.bank.loanmaintenance.api.server.model.AssessLoanAtRiskInput;
import com.acme.bank.loanmaintenance.api.server.model.EarlierReview;
import com.acme.bank.loanmaintenance.api.server.model.LoanDecision;
import com.acme.bank.loanmaintenance.api.server.model.LocalizedText;
import com.acme.bank.loanmaintenance.api.server.model.ModuleStatus;
import com.acme.bank.loanmaintenance.api.server.model.OpenTask;
import com.acme.bank.loanmaintenance.api.server.model.PortfolioReviewCase;
import com.acme.bank.loanmaintenance.api.server.model.PortfolioReviewLoan;
import com.acme.bank.loanmaintenance.api.server.model.Problem;
import com.acme.bank.loanmaintenance.api.server.model.Refusal;
import com.acme.bank.loanmaintenance.api.server.model.StartPortfolioReviewInput;
import com.acme.bank.loanmaintenance.api.server.model.StartedPortfolioReview;
import com.acme.bank.loanmaintenance.review.ReviewRefusedException;
import com.acme.bank.loanmaintenance.review.ReviewRequestRules;
import com.acme.bank.loanmaintenance.review.ReviewStillRunningException;

import io.vanillabp.cockpit.support.usertask.BcUserTaskExceptionHandler;

import java.util.List;

/**
 * Driving adapter: the API of the module for people in a browser, its forms and the process
 * driver. It implements the interface generated from {@code loan-maintenance.yaml}.
 *
 * <p>
 * Who may call is decided here, with the user the cockpit says is logged in ({@link Cockpit}):
 * only risk managers start a portfolio review, and only the risk team works on the task "Assess loan
 * at risk". Everybody else gets 403. The button in the header
 * is for risk managers only as well, but that decides what a user sees. This check decides what a
 * user may do, because anybody can call an endpoint with a tool.
 * </p>
 */
@RestController
@Import(BcUserTaskExceptionHandler.class)
public class ApiController implements LoanMaintenanceApi {

  @Autowired
  private Service loanMaintenance;

  @Autowired
  private AssessmentService assessments;

  @Autowired
  private PortfolioReviewCaseService reviewCases;

  @Autowired
  private Cockpit cockpit;

  @Override
  public ModuleStatus status() {

    return new ModuleStatus(loanMaintenance.moduleId());

  }

  @Override
  @ResponseStatus(HttpStatus.CREATED)
  public StartedPortfolioReview startPortfolioReview(
      final StartPortfolioReviewInput startPortfolioReviewInput) {

    // The risk manager is the user the cockpit says is logged in. What the dialog says is not trusted.
    final var riskManager = cockpit.requireMemberOf(Groups.RISK_MANAGERS);

    return new StartedPortfolioReview(loanMaintenance.request(startPortfolioReviewInput.reason(), riskManager.id()));

  }

  @Override
  public PortfolioReviewCase getPortfolioReviewCase(
      final String reviewNumber) {

    cockpit.requireMemberOfOneOf(WorkflowTaskHandler.GROUPS_WHO_SEE_A_REVIEW);
    final var view = reviewCases.caseOf(reviewNumber);
    return new PortfolioReviewCase(
        view.reviewNumber(),
        new LocalizedText(view.kind().english(), view.kind().german()),
        new LocalizedText(view.status().english(), view.status().german()),
        view.requestedBy(),
        view.reason(),
        view.startedAt(),
        view.finishedAt(),
        view
            .loans()
            .stream()
            .map(loan -> new PortfolioReviewLoan(
                loan.loanAccountNumber(),
                loan.customerName(),
                loan.oldScore(),
                loan.newScore(),
                loan.atRisk(),
                decisionOf(loan.decision()),
                loan.decidedBy()))
            .toList());

  }

  /**
   * The number names no portfolio review.
   *
   * @param unknown The number nobody knows.
   */
  @ExceptionHandler(UnknownPortfolioReviewException.class)
  @ResponseStatus(HttpStatus.NOT_FOUND)
  public void unknownReview(
      final UnknownPortfolioReviewException unknown) {
    // The status says it all.
  }

  @Override
  public OpenTask openAssessLoanAtRisk(
      final String reviewNumber,
      final String loanAccountNumber) {

    cockpit.requireMemberOf(Groups.RISK_TEAM);
    return new OpenTask(assessments.openTaskOf(reviewNumber, loanAccountNumber));

  }

  @Override
  public AssessLoanAtRiskForm getAssessLoanAtRiskForm(
      final String reviewNumber,
      final String taskId) {

    final var reader = cockpit.requireMemberOrWorker(Groups.RISK_TEAM,
        user -> assessments.workedOn(reviewNumber, taskId, user));
    final var form = assessments.form(reviewNumber, taskId, reader.groups().contains(Groups.RISK_TEAM));
    return new AssessLoanAtRiskForm(
        form.reviewNumber(),
        form.loanAccountNumber(),
        form.customerNumber(),
        form.customerName(),
        form.amount(),
        form.payoutDate(),
        form.oldScore(),
        form.newScore(),
        form.onWatchList(),
        form
            .history()
            .stream()
            .map(earlier -> new EarlierReview(
                earlier.reviewNumber(),
                earlier.reviewedAt(),
                earlier.oldScore(),
                earlier.newScore(),
                decisionOf(earlier.decision()),
                earlier.decidedBy()))
            .toList(),
        decisionOf(form.decision()),
        form.comment(),
        form.readOnly());

  }

  @Override
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void saveAssessLoanAtRiskDraft(
      final String reviewNumber,
      final String taskId,
      final AssessLoanAtRiskInput input) {

    final var analyst = cockpit.requireMemberOf(Groups.RISK_TEAM);
    assessments.saveDraft(reviewNumber, taskId, entryOf(input), analyst.id());

  }

  @Override
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void completeAssessLoanAtRisk(
      final String reviewNumber,
      final String taskId,
      final AssessLoanAtRiskInput input) {

    final var analyst = cockpit.requireMemberOf(Groups.RISK_TEAM);
    assessments.complete(reviewNumber, taskId, entryOf(input), analyst.id());

  }

  private static AssessLoanAtRiskEntry entryOf(
      final AssessLoanAtRiskInput input) {

    return new AssessLoanAtRiskEntry(
        (input.decision() == null) ? null : com.acme.bank.loanmaintenance.model.LoanDecision.valueOf(input
            .decision()
            .name()),
        input.comment());

  }

  private static LoanDecision decisionOf(
      final com.acme.bank.loanmaintenance.model.LoanDecision decision) {

    return (decision == null) ? null : LoanDecision.valueOf(decision.name());

  }

  /**
   * The reason is missing or too long. The answer names the wrong field.
   *
   * @param refused The refusal of the service.
   * @return The wrong fields.
   */
  @ExceptionHandler(ReviewRefusedException.class)
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  public Refusal refused(
      final ReviewRefusedException refused) {

    return new Refusal(refused
        .getProblems()
        .stream()
        .map(problem -> new Problem(problem.field(), problem.code()))
        .toList());

  }

  /**
   * A requested review runs. The answer is 409 with the code the dialog turns into its message.
   *
   * @return The one problem, which is not a field of the dialog.
   */
  @ExceptionHandler(ReviewStillRunningException.class)
  @ResponseStatus(HttpStatus.CONFLICT)
  public Refusal stillRunning() {

    return new Refusal(List.of(new Problem(ReviewRequestRules.REVIEW, "STILL_RUNNING")));

  }

}
