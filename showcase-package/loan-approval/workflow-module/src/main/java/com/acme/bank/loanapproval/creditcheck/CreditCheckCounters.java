package com.acme.bank.loanapproval.creditcheck;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

public interface CreditCheckCounters extends JpaRepository<CreditCheckCounter, Integer> {

  /**
   * Reads the counter of a year and locks it until the end of the transaction. Two cases which
   * ask at the same moment get two numbers.
   *
   * @param year The year of the credit check.
   * @return The counter, or empty if no credit check was started in that year.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select c from CreditCheckCounter c where c.checkYear = :year")
  Optional<CreditCheckCounter> lockedFor(
      @Param("year") int year);

}
