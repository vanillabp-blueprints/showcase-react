package com.acme.bank.loanmaintenance.model;

import java.util.List;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

public interface ReviewedLoans extends JpaRepository<ReviewedLoan, String> {

  List<ReviewedLoan> findByReviewNumber(
      String reviewNumber);

  boolean existsByReviewNumber(
      String reviewNumber);

  /**
   * The loan accounts which a review with this status holds.
   *
   * @param status The status, {@code RUNNING} for the loans which another review holds.
   * @return The numbers of the loan accounts.
   */
  @Query("select r.loanAccountNumber from ReviewedLoan r, LoanMaintenance a where a.reviewNumber = r.reviewNumber and a.status = :status")
  List<String> loanAccountNumbersOfReviews(
      @Param("status") ReviewStatus status);

  /**
   * The row of a loan in a review, locked until the end of the transaction. The credit check may
   * answer twice at the same moment, and the second answer has to see what the first one did.
   *
   * @param id The review number and the loan account number, see {@link ReviewedLoan#idOf}.
   * @return The row, or empty if the review holds no such loan.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select r from ReviewedLoan r where r.id = :id")
  Optional<ReviewedLoan> lockedById(
      @Param("id") String id);

  /**
   * The row which belongs to a user task.
   *
   * @param taskId The id the BPMS gave the task.
   * @return The row, or empty if no loan has this task.
   */
  Optional<ReviewedLoan> findByTaskId(
      String taskId);

  /**
   * The open task of a review, for the loan which was named.
   *
   * @param reviewNumber      The number of the review.
   * @param loanAccountNumber The number of the loan account.
   * @return The row, or empty if the loan has no open task.
   */
  Optional<ReviewedLoan> findByReviewNumberAndLoanAccountNumberAndTaskOpenTrue(
      String reviewNumber,
      String loanAccountNumber);

  /**
   * The first loan of a review which has an open task.
   *
   * @param reviewNumber The number of the review.
   * @return The row, or empty if no loan of the review has an open task.
   */
  Optional<ReviewedLoan> findFirstByReviewNumberAndTaskOpenTrueOrderByLoanAccountNumber(
      String reviewNumber);

  /**
   * The earlier reviews of a loan which are done with it, the oldest first.
   *
   * @param loanAccountNumber The number of the loan account.
   * @param reviewNumber      The review which is not an earlier one.
   * @return The rows of the earlier reviews.
   */
  List<ReviewedLoan> findByLoanAccountNumberAndReviewNumberNotAndReviewedAtNotNullOrderByReviewedAt(
      String loanAccountNumber,
      String reviewNumber);

}
