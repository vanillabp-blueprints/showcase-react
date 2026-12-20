package com.acme.bank.loanmaintenance.model;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

public interface AggregateRepository extends JpaRepository<Aggregate, String> {

  /**
   * Whether a review of this kind has this status.
   *
   * @param kind   How the review started.
   * @param status What the review is doing.
   * @return True if there is one.
   */
  boolean existsByKindAndStatus(
      ReviewKind kind,
      ReviewStatus status);

  /**
   * Reads a review and locks it until the end of the transaction. The credit checks of the loans
   * answer at about the same time, and the loans at risk are written to the review one after the
   * other, each answer seeing what the one before wrote.
   *
   * @param reviewNumber The number of the review.
   * @return The review, or empty if there is none.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select r from LoanMaintenance r where r.reviewNumber = :number")
  Optional<Aggregate> lockedById(
      @Param("number") String reviewNumber);

}
