package com.acme.bank.loanmaintenance.register;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import jakarta.persistence.LockModeType;

public interface LoanRegisterEntries extends JpaRepository<LoanRegisterEntry, String> {

  /**
   * Every loan of the register, locked until the end of the transaction. Two reviews which select
   * at the same moment do not take the same loan: the second one waits and then finds the loans of
   * the first one held.
   *
   * @return The loans in the order of their loan account numbers.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select e from LoanRegisterEntry e order by e.loanAccountNumber")
  List<LoanRegisterEntry> allLocked();

}
