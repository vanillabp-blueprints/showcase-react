package com.acme.bank.loanapproval;

import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.externalsystems.correspondence.Correspondence;
import com.acme.bank.externalsystems.correspondence.Letter;
import com.acme.bank.externalsystems.correspondence.Recipient;
import com.acme.bank.externalsystems.correspondence.Template;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.LoanRejectionReason;
import com.acme.bank.loanapproval.model.LoanRequestStatus;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of a loan request which the bank rejects: the letter to the customer with the
 * reason, and the status which ends the case. It never touches VanillaBP: the BPMS reaches it
 * through {@link WorkflowTaskHandler}.
 */
@Slf4j
@Service
@Transactional
public class RejectionService {

  @Autowired
  private Correspondence correspondence;

  /**
   * The process reached "Send rejection letter". The customer gets the letter {@code LOAN_REJECTED}
   * with the reason, and the loan request is rejected, which ends the case. The reference of the
   * letter has no round in it: a loan request is rejected once, so a task which the BPMS delivers
   * twice sends one letter.
   *
   * @param loanRequest The loan request.
   * @param reason      The reason the process brings along.
   */
  public void reject(
      final Aggregate loanRequest,
      final LoanRejectionReason reason) {

    final var number = loanRequest.getLoanRequestNumber();
    final var letterId = correspondence.send(new Letter(
        number + "-LOAN_REJECTED",
        Template.LOAN_REJECTED,
        Recipient.customer(loanRequest.getCustomerNumber()),
        loanRequest.getCustomerPreferredLanguage(),
        Map.of(
            "loanRequestNumber", number,
            "amount", loanRequest.getAmount().toPlainString() + " EUR",
            "reason", reason.name()),
        List.of()));

    loanRequest.setStatus(LoanRequestStatus.REJECTED);

    log.info("Loan request '{}' is rejected for the reason {}, the customer got the letter '{}'", number, reason,
        letterId);

  }

}
