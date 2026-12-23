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
import com.acme.bank.externalsystems.esignature.ContractSigning;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.LoanRequestStatus;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the steps of the event subprocess "Withdraw loan request": it records the
 * withdrawal and tells the customer and the partner bank. It never touches VanillaBP: the BPMS
 * reaches it through {@link WorkflowTaskHandler}. What starts the subprocess is
 * {@link CaseService#withdraw}.
 */
@Slf4j
@Service
@Transactional
public class WithdrawalService {

  @Autowired
  private ContractSigning contractSigning;

  @Autowired
  private Correspondence correspondence;

  /**
   * "Record withdrawal": the status becomes {@code Withdrawn}. The reason and the user are on the
   * loan request already, they were kept when the user withdrew. An envelope which is open at the
   * e-signature service is voided, so the customer cannot sign any more. An envelope which cannot be
   * voided was signed or declined meanwhile, and the withdrawal does not need it.
   *
   * @param loanRequest The loan request.
   */
  public void record(
      final Aggregate loanRequest) {

    final var number = loanRequest.getLoanRequestNumber();
    final var envelopeId = loanRequest.getContractEnvelopeId();
    if (envelopeId != null) {
      final var voided = contractSigning.voidEnvelope(envelopeId);
      log.info("The envelope '{}' of withdrawn loan request '{}' {}", envelopeId, number,
          voided ? "is voided" : "was answered before and stays as it is");
    }
    loanRequest.setStatus(LoanRequestStatus.WITHDRAWN);

    log.info("'{}' withdrew loan request '{}', the status is {}", loanRequest.getWithdrawnBy(), number,
        loanRequest.getStatus());

  }

  /**
   * "Confirm withdrawal": the letter {@code WITHDRAWAL_CONFIRMED} goes to the customer, in the
   * language of the customer, and to the partner bank if one was chosen. The reference of a letter
   * names its recipient, so a task delivered twice sends each letter once.
   *
   * @param loanRequest The loan request.
   */
  public void confirm(
      final Aggregate loanRequest) {

    final var number = loanRequest.getLoanRequestNumber();
    send(number + "-WITHDRAWAL_CONFIRMED-1", Recipient.customer(loanRequest.getCustomerNumber()),
        loanRequest.getCustomerPreferredLanguage(), number);
    if (loanRequest.getPartnerBankId() != null) {
      send(number + "-WITHDRAWAL_CONFIRMED-2", Recipient.partnerBank(loanRequest.getPartnerBankId()), "en", number);
    }

  }

  private void send(
      final String reference,
      final Recipient to,
      final String language,
      final String loanRequestNumber) {

    final var letterId = correspondence.send(new Letter(
        reference,
        Template.WITHDRAWAL_CONFIRMED,
        to,
        language,
        Map.of("loanRequestNumber", loanRequestNumber),
        List.of()));

    log.info("The withdrawal of loan request '{}' went to {} '{}' as letter '{}'", loanRequestNumber, to.kind(), to.id(),
        letterId);

  }

}
