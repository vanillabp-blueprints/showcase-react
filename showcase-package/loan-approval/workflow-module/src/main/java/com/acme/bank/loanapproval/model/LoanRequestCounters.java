package com.acme.bank.loanapproval.model;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

public interface LoanRequestCounters extends JpaRepository<LoanRequestCounter, Integer> {

  /**
   * Reads the counter of a year and locks it until the end of the transaction. Two advisors who
   * press the button at the same moment get two numbers.
   *
   * @param year The year of the loan request.
   * @return The counter, or empty if no loan request was taken in that year.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select c from LoanRequestCounter c where c.requestYear = :year")
  Optional<LoanRequestCounter> lockedFor(
      @Param("year") int year);

}
