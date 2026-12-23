package com.acme.bank.loanapproval.overdraft;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

public interface OverdraftRequestRepository extends JpaRepository<OverdraftRequest, String> {

  /**
   * Reads an overdraft request and locks it until the end of the transaction. The credit check may
   * report twice at the same moment, and the second report has to see what the first one did.
   *
   * @param overdraftRequestNumber The number of the overdraft request.
   * @return The overdraft request, or empty if there is none.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select o from OverdraftRequest o where o.overdraftRequestNumber = :number")
  Optional<OverdraftRequest> lockedById(
      @Param("number") String overdraftRequestNumber);

}
