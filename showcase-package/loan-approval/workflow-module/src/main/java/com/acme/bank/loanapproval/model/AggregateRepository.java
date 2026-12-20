package com.acme.bank.loanapproval.model;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

public interface AggregateRepository extends JpaRepository<Aggregate, String> {

  /**
   * Reads a loan request and locks it until the end of the transaction. The clerks complete the
   * tasks "Check document" of one loan request at the same time, and the one who completes the
   * last of them has to see all the others as done. The lock lets them pass one after the other.
   *
   * @param loanRequestNumber The number of the loan request.
   * @return The loan request, or empty if there is none.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select l from LoanApproval l where l.loanRequestNumber = :number")
  Optional<Aggregate> lockedById(
      @Param("number") String loanRequestNumber);

}
