package com.acme.bank.loanapproval;

import java.time.Clock;
import java.time.OffsetDateTime;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.externalsystems.corebanking.CoreBanking;
import com.acme.bank.externalsystems.corebanking.LoanPayout;
import com.acme.bank.interaction.PaidOutLoan;
import com.acme.bank.interaction.PaidOutLoans;
import com.acme.bank.loanapproval.config.LoanApprovalProperties;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.payout.PayoutSchedule;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the end of the loan request: the withdrawal period, the payout run, the
 * payout in core banking and the register of paid-out loans. It never touches VanillaBP: the
 * process is reached through {@link Workflow}, and the BPMS reaches it through
 * {@link WorkflowTaskHandler}.
 */
@Slf4j
@Service
@Transactional
public class PayoutService {

  @Autowired
  private LoanApprovalProperties properties;

  @Autowired
  private CoreBanking coreBanking;

  /** The register of paid-out loans, which loan-maintenance implements. */
  @Autowired
  private PaidOutLoans paidOutLoans;

  @Autowired
  private Workflow workflow;

  @Autowired
  private Clock clock;

  /**
   * The process is about to wait for the end of the withdrawal period. The timer "Withdrawal
   * period over" reads the moment from the loan request, which counts it from the signing.
   *
   * @param loanRequest The loan request, whose contract the customer signed.
   */
  public void awaitWithdrawalPeriod(
      final Aggregate loanRequest) {

    loanRequest.setStatus(LoanRequestStatus.WITHDRAWAL_PERIOD);
    loanRequest.setWithdrawalPeriodEndsAt(PayoutSchedule
        .of(properties)
        .withdrawalPeriodEnds(loanRequest.getContractSignedAt(), loanRequest.getAmount()));
    workflow.caseChanged(loanRequest);

    log.info("Loan request '{}' may be withdrawn until {}", loanRequest.getLoanRequestNumber(),
        loanRequest.getWithdrawalPeriodEndsAt());

  }

  /**
   * The withdrawal period is over and the process is about to wait for the next payout run. The
   * timer "Next payout run" reads the moment from the loan request.
   *
   * @param loanRequest The loan request.
   */
  public void awaitPayoutRun(
      final Aggregate loanRequest) {

    loanRequest.setStatus(LoanRequestStatus.WAITING_FOR_PAYOUT);
    loanRequest.setPayoutRunAt(PayoutSchedule
        .of(properties)
        .nextPayoutRun(OffsetDateTime.now(clock)));
    workflow.caseChanged(loanRequest);

    log.info("Loan request '{}' is paid out at the payout run of {}", loanRequest.getLoanRequestNumber(),
        loanRequest.getPayoutRunAt());

  }

  /**
   * "Pay out loan": core banking opens the loan account and pays the amount to the first current
   * account of the customer. A loan request which has its loan account asks nothing again, and
   * core banking itself pays a loan request number only once, so a second delivery of the task
   * pays nothing twice.
   *
   * @param loanRequest The loan request whose payout run has come.
   */
  public void payOut(
      final Aggregate loanRequest) {

    if (loanRequest.getLoanAccountNumber() != null) {
      log.info("Loan request '{}' was paid out before on '{}'", loanRequest.getLoanRequestNumber(),
          loanRequest.getLoanAccountNumber());
      return;
    }

    final var account = coreBanking.payOutLoan(new LoanPayout(
        loanRequest.getLoanRequestNumber(),
        loanRequest.getCustomerNumber(),
        loanRequest.getAmount(),
        loanRequest.getTermMonths(),
        loanRequest.getInterestRatePercent(),
        loanRequest.getMonthlyInstalment(),
        loanRequest.getCustomerCurrentAccount(),
        loanRequest.getPartnerBankId()));
    loanRequest.setLoanAccountNumber(account.loanAccountNumber());
    loanRequest.setPaidOutAt(account.paidOutAt());

    log.info("Loan request '{}' was paid out on the loan account '{}'", loanRequest.getLoanRequestNumber(),
        account.loanAccountNumber());

  }

  /**
   * "Register loan for portfolio review": loan-maintenance takes the paid-out loan into its
   * register. The status is {@code Paid out} from here on, and the case ends with the next step.
   * Registering a loan account twice changes nothing, so a second delivery is safe.
   *
   * @param loanRequest The loan request which was paid out.
   * @throws IllegalStateException If the loan request has no loan account.
   */
  public void registerLoan(
      final Aggregate loanRequest) {

    if (loanRequest.getLoanAccountNumber() == null) {
      throw new IllegalStateException("Loan request '" + loanRequest.getLoanRequestNumber()
          + "' has no loan account, so there is nothing to register");
    }

    paidOutLoans.register(new PaidOutLoan(
        loanRequest.getLoanAccountNumber(),
        loanRequest.getLoanRequestNumber(),
        loanRequest.getCustomerNumber(),
        loanRequest.customerName(),
        loanRequest.getAmount(),
        loanRequest.getTermMonths(),
        loanRequest
            .getPaidOutAt()
            .toLocalDate(),
        loanRequest.getScore()));
    loanRequest.setStatus(LoanRequestStatus.PAID_OUT);
    workflow.caseChanged(loanRequest);

    log.info("Loan account '{}' of loan request '{}' is registered for the portfolio review",
        loanRequest.getLoanAccountNumber(), loanRequest.getLoanRequestNumber());

  }

}
