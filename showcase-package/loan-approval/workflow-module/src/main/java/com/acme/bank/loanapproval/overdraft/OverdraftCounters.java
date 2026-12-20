package com.acme.bank.loanapproval.overdraft;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

public interface OverdraftCounters extends JpaRepository<OverdraftCounter, Integer> {

  /**
   * Reads the counter of a year and locks it until the end of the transaction. Two advisors who
   * request at the same moment get two numbers.
   *
   * @param year The year of the overdraft request.
   * @return The counter, or empty if no overdraft request was taken in that year.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select c from OverdraftCounter c where c.requestYear = :year")
  Optional<OverdraftCounter> lockedFor(
      @Param("year") int year);

}
