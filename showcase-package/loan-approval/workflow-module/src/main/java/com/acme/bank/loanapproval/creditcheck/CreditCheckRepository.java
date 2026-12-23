package com.acme.bank.loanapproval.creditcheck;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

public interface CreditCheckRepository extends JpaRepository<CreditCheck, String> {

  /**
   * Reads a credit check and locks it until the end of the transaction. The agency may call twice
   * at the same moment, and the second call has to see what the first one did.
   *
   * @param creditCheckNumber The number of the credit check.
   * @return The credit check, or empty if there is none.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select c from CreditCheck c where c.creditCheckNumber = :number")
  Optional<CreditCheck> lockedById(
      @Param("number") String creditCheckNumber);

  /**
   * Reads the credit check the agency knows under its own reference, and locks it until the end
   * of the transaction.
   *
   * @param agencyReference The reference the agency gave the inquiry.
   * @return The credit check, or empty if the agency has none under this reference.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select c from CreditCheck c where c.agencyReference = :reference")
  Optional<CreditCheck> lockedByAgencyReference(
      @Param("reference") String agencyReference);

  /**
   * Whether a case asked for the credit check of a part of itself already, for example of a loan.
   *
   * @param askedBy          The kind of case which asked.
   * @param askingCaseNumber The number of the case which asked.
   * @param askingCaseItem   The part of the case.
   * @return True if the credit check exists.
   */
  boolean existsByAskedByAndAskingCaseNumberAndAskingCaseItem(
      Asker askedBy,
      String askingCaseNumber,
      String askingCaseItem);

}
