package com.acme.bank.loanmaintenance;

import java.time.Clock;
import java.time.OffsetDateTime;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.loanmaintenance.model.Aggregate;
import com.acme.bank.loanmaintenance.model.AggregateRepository;
import com.acme.bank.loanmaintenance.model.ReviewedLoan;
import com.acme.bank.loanmaintenance.model.ReviewedLoans;
import com.acme.bank.loanmaintenance.register.LoanRegisterEntries;
import com.acme.bank.loanmaintenance.review.LoanRiskRules;
import com.acme.bank.loanmaintenance.review.ReviewRefusedException;

import io.vanillabp.cockpit.support.usertask.BcTaskNotOpenException;
import io.vanillabp.cockpit.support.usertask.BcUnknownTaskException;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the user task "Assess loan at risk": a risk analyst decides what to do with a
 * loan whose new score is low. The task belongs to one loan of a review, so the loan's row holds
 * the task, the draft and the decision. The loans of a review run side by side and every task writes
 * the row of its own loan and no other. It never touches VanillaBP: the process is reached through
 * {@link Workflow}, and the BPMS reaches it through {@link WorkflowTaskHandler}.
 */
@Slf4j
@Service
@Transactional
public class AssessmentService {

  @Autowired
  private AggregateRepository reviews;

  @Autowired
  private ReviewedLoans reviewedLoans;

  @Autowired
  private LoanRegisterEntries register;

  @Autowired
  private Workflow workflow;

  @Autowired
  private Clock clock;

  /**
   * The process opened the user task for one loan. The row of the loan keeps the id of the task.
   *
   * @param review            The review.
   * @param loanAccountNumber The loan of this run of the section.
   * @param taskId            The id of the user task just created.
   */
  public void opened(
      final Aggregate review,
      final String loanAccountNumber,
      final String taskId) {

    final var loan = reviewedLoans
        .lockedById(ReviewedLoan.idOf(review.getReviewNumber(), loanAccountNumber))
        .orElseThrow();
    loan.setTaskId(taskId);
    loan.setTaskOpen(true);

    log.info("Loan '{}' of portfolio review '{}' waits for the risk team: score {} (before {})", loanAccountNumber,
        review.getReviewNumber(), loan.getNewScore(), loan.getOldScore());

  }

  /**
   * The process took a user task away before somebody completed it.
   *
   * @param taskId The id of the user task which was canceled.
   */
  public void canceled(
      final String taskId) {

    reviewedLoans
        .findByTaskId(taskId)
        .ifPresent(loan -> loan.setTaskOpen(false));

  }

  /**
   * The id of the open user task of a loan of a review.
   *
   * @param reviewNumber      The number of the review.
   * @param loanAccountNumber The loan, or {@code null} for the first loan which has an open task.
   * @return The id of the task.
   * @throws BcUnknownTaskException If no such task is open.
   */
  @Transactional(readOnly = true)
  public String openTaskOf(
      final String reviewNumber,
      final String loanAccountNumber) {

    final var loan = (loanAccountNumber == null)
        ? reviewedLoans.findFirstByReviewNumberAndTaskOpenTrueOrderByLoanAccountNumber(reviewNumber)
        : reviewedLoans.findByReviewNumberAndLoanAccountNumberAndTaskOpenTrue(reviewNumber, loanAccountNumber);
    return loan
        .map(ReviewedLoan::getTaskId)
        .orElseThrow(() -> new BcUnknownTaskException(reviewNumber, "assessLoanAtRisk"));

  }

  /**
   * What the form of "Assess loan at risk" shows.
   *
   * @param reviewNumber The number of the review, the business id of the task.
   * @param taskId       The id of the user task.
   * @param member       Whether the user may work on the task. Somebody else who worked on it reads it only.
   * @return The case data to read, the earlier reviews of the loan and the draft, or the decision if the task is done.
   * @throws BcUnknownTaskException If the review has no such task.
   */
  @Transactional(readOnly = true)
  public AssessLoanAtRiskView form(
      final String reviewNumber,
      final String taskId,
      final boolean member) {

    final var loan = loanOf(reviewNumber, taskId);
    final var done = !loan.isTaskOpen();
    final var entry = register
        .findById(loan.getLoanAccountNumber())
        .orElseThrow();
    final var earlier = reviewedLoans
        .findByLoanAccountNumberAndReviewNumberNotAndReviewedAtNotNullOrderByReviewedAt(loan.getLoanAccountNumber(),
            reviewNumber)
        .stream()
        .map(AssessLoanAtRiskView.EarlierReview::of)
        .toList();
    return new AssessLoanAtRiskView(
        reviewNumber,
        loan.getLoanAccountNumber(),
        loan.getCustomerNumber(),
        loan.getCustomerName(),
        entry.getAmount(),
        entry.getPayoutDate(),
        loan.getOldScore(),
        loan.getNewScore(),
        entry.isOnWatchList(),
        earlier,
        done ? loan.getDecision() : loan.getDraftDecision(),
        done ? loan.getComment() : loan.getDraftComment(),
        !member || done);

  }

  /**
   * Keeps the form with the task. It changes the row of the task only: the loan, the register and the
   * process know nothing about a draft.
   *
   * @param reviewNumber The number of the review.
   * @param taskId       The id of the user task.
   * @param entry        What the analyst entered so far.
   * @param user         The user who saves.
   */
  public void saveDraft(
      final String reviewNumber,
      final String taskId,
      final AssessLoanAtRiskEntry entry,
      final String user) {

    final var loan = openLoanOf(reviewNumber, taskId);
    loan.setDraftDecision(entry.decision());
    loan.setDraftComment(entry.comment());
    if (loan.recordWork(user)) {
      workflow.taskChanged(reviews
          .findById(reviewNumber)
          .orElseThrow(() -> new BcUnknownTaskException(reviewNumber, taskId)), taskId);
    }

  }

  /**
   * The analyst decided. The decision is required, the comment unless the decision is No action. The
   * task is completed and the process goes on to write the result into the register.
   *
   * @param reviewNumber The number of the review.
   * @param taskId       The id of the user task.
   * @param entry        What the analyst entered.
   * @param user         The analyst who completes the task.
   * @throws ReviewRefusedException If an entry is missing, too long or not allowed. The task stays open.
   */
  public void complete(
      final String reviewNumber,
      final String taskId,
      final AssessLoanAtRiskEntry entry,
      final String user) {

    final var review = reviews
        .findById(reviewNumber)
        .orElseThrow(() -> new BcUnknownTaskException(reviewNumber, taskId));
    final var loan = openLoanOf(reviewNumber, taskId);
    final var onWatchList = register
        .findById(loan.getLoanAccountNumber())
        .orElseThrow()
        .isOnWatchList();
    final var problems = LoanRiskRules.problemsOf(entry.decision(), entry.comment(), onWatchList);
    if (!problems.isEmpty()) {
      throw new ReviewRefusedException(problems);
    }

    final var comment = ((entry.comment() == null) || entry.comment().isBlank()) ? null : entry.comment().strip();
    loan.setDecision(entry.decision());
    loan.setComment(comment);
    loan.setDecidedBy(user);
    loan.recordWork(user);
    loan.setDecidedAt(OffsetDateTime.now(clock));
    loan.setTaskOpen(false);
    workflow.completeUserTask(review, taskId);

    log.info("'{}' decided {} for loan '{}' of portfolio review '{}'", user, entry.decision(), loan.getLoanAccountNumber(),
        reviewNumber);

  }

  /**
   * Whether a user worked on the task of a loan of a review.
   *
   * @param reviewNumber The number of the review.
   * @param taskId       The id of the user task.
   * @param user         The user name.
   * @return True if the user saved a draft or completed the task. False also if there is no such task.
   */
  @Transactional(readOnly = true)
  public boolean workedOn(
      final String reviewNumber,
      final String taskId,
      final String user) {

    return reviewedLoans
        .findByTaskId(taskId)
        .filter(found -> found
            .getReviewNumber()
            .equals(reviewNumber))
        .map(loan -> loan
            .workedOnUsers()
            .contains(user))
        .orElse(false);

  }

  private ReviewedLoan loanOf(
      final String reviewNumber,
      final String taskId) {

    return reviewedLoans
        .findByTaskId(taskId)
        .filter(found -> found
            .getReviewNumber()
            .equals(reviewNumber))
        .orElseThrow(() -> new BcUnknownTaskException(reviewNumber, taskId));

  }

  private ReviewedLoan openLoanOf(
      final String reviewNumber,
      final String taskId) {

    final var loan = loanOf(reviewNumber, taskId);
    if (!loan.isTaskOpen()) {
      throw new BcTaskNotOpenException(reviewNumber, taskId);
    }
    return loan;

  }

}
