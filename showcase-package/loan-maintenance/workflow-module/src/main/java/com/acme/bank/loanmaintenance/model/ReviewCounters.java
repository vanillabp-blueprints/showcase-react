package com.acme.bank.loanmaintenance.model;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

public interface ReviewCounters extends JpaRepository<ReviewCounter, Integer> {

  /**
   * Reads the counter of a year and locks it until the end of the transaction. Two reviews which
   * start at the same moment get two numbers, and a second press of the button waits until the
   * first one is taken.
   *
   * @param year The year of the review.
   * @return The counter, or empty if no review started in that year.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select c from ReviewCounter c where c.reviewYear = :year")
  Optional<ReviewCounter> lockedFor(
      @Param("year") int year);

}
