package com.acme.bank.loanmaintenance.register;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.interaction.PaidOutLoan;
import com.acme.bank.interaction.PaidOutLoans;

import lombok.extern.slf4j.Slf4j;

/**
 * The register of paid-out loans. It implements what {@code loan-approval} calls through
 * {@link PaidOutLoans}: the call joins the transaction of the caller, so a loan is in the register
 * exactly when the step of the caller which registered it is committed.
 */
@Slf4j
@Service
@Transactional
public class LoanRegister implements PaidOutLoans {

  @Autowired
  private LoanRegisterEntries entries;

  /**
   * Enters a paid-out loan into the register. A loan account which is in the register already is
   * left as it is: the step of the caller may run twice, and the entry may have been reviewed
   * meanwhile.
   *
   * @param loan The paid-out loan.
   */
  @Override
  public void register(
      final PaidOutLoan loan) {

    if (entries.existsById(loan.loanAccountNumber())) {
      log.info("Loan account '{}' is in the register already", loan.loanAccountNumber());
      return;
    }

    entries.save(LoanRegisterEntry
        .builder()
        .loanAccountNumber(loan.loanAccountNumber())
        .loanRequestNumber(loan.loanRequestNumber())
        .customerNumber(loan.customerNumber())
        .customerName(loan.customerName())
        .amount(loan.amount())
        .termMonths(loan.termMonths())
        .payoutDate(loan.payoutDate())
        .scoreAtPayout(loan.score())
        .lastKnownScore(loan.score())
        .build());

    log.info("Loan account '{}' of loan request '{}' entered the register", loan.loanAccountNumber(),
        loan.loanRequestNumber());

  }

}
