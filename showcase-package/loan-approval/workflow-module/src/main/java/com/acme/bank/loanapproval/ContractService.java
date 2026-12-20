package com.acme.bank.loanapproval;

import java.time.Clock;
import java.time.OffsetDateTime;

import java.util.ArrayList;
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
import com.acme.bank.externalsystems.esignature.ContractToSign;
import com.acme.bank.externalsystems.esignature.SignatureEvent;
import com.acme.bank.externalsystems.esignature.SignatureEvents;
import com.acme.bank.externalsystems.esignature.UnknownEnvelopeException;
import com.acme.bank.loanapproval.LoanRequestRefusedException.Problem;
import com.acme.bank.loanapproval.config.LoanApprovalProperties;
import com.acme.bank.loanapproval.contract.ContractPdf;
import com.acme.bank.loanapproval.contract.ContractReference;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.LoanRequestStatus;
import com.acme.bank.loanapproval.model.usertask.CheckContractTaskData;
import com.acme.bank.loanapproval.model.usertask.Task;

import io.vanillabp.cockpit.support.usertask.BcTaskNotOpenException;
import io.vanillabp.cockpit.support.usertask.BcUnknownTaskException;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the contract: it makes the contract, sends it for signing, takes what
 * the customer did, lets the back office check the signed contract and sends the copies. It never touches VanillaBP: the process is reached through {@link Workflow},
 * and the BPMS reaches it through {@link WorkflowTaskHandler}. The e-signature service reaches
 * it through {@link SignatureEvents}.
 */
@Slf4j
@Service
@Transactional
public class ContractService implements SignatureEvents {

  @Autowired
  private ContractSigning contractSigning;

  @Autowired
  private LoanApprovalProperties properties;

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private Workflow workflow;

  @Autowired
  private Correspondence correspondence;

  @Autowired
  private Clock clock;

  /**
   * "Send contract for signing": the service makes the PDF and hands it to the e-signature
   * service, which sends it to the customer by e-mail. The customer can sign until the offer
   * expires. A second delivery of the task sends nothing: the envelope exists already.
   *
   * @param loanRequest The loan request, which has its offer.
   */
  public void sendForSigning(
      final Aggregate loanRequest) {

    if (loanRequest.getContractEnvelopeId() != null) {
      log.info("The contract of loan request '{}' was sent before as '{}'", loanRequest.getLoanRequestNumber(),
          loanRequest.getContractEnvelopeId());
      return;
    }

    final var expiresAt = OffsetDateTime
        .now(clock)
        .plus(properties.offerValidFor());
    loanRequest.setOfferExpiresAt(expiresAt);
    loanRequest.setStatus(LoanRequestStatus.WAITING_FOR_SIGNATURE);
    final var number = loanRequest.getLoanRequestNumber();
    final var envelopeId = contractSigning.send(new ContractToSign(
        ContractReference.of(number),
        "Loan contract " + number,
        ContractPdf.of(loanRequest),
        new ContractToSign.Signer(
            loanRequest.customerName(),
            loanRequest.getCustomerEmail(),
            loanRequest.getCustomerPreferredLanguage()),
        expiresAt));
    loanRequest.setContractEnvelopeId(envelopeId);
    workflow.caseChanged(loanRequest);

    log.info("The contract of loan request '{}' went to the signer as '{}', valid until {}", number, envelopeId,
        expiresAt);

  }

  /**
   * The e-signature service reports. The loan request is found by the reference of the contract,
   * which is its number. The first answer counts, while the case waits for it: a signature goes on
   * to the check, a refusal ends the case. An event which comes again, also with another moment,
   * or after the case went on or ended, changes nothing.
   *
   * @param event What the signer did.
   * @throws UnknownEnvelopeException If no loan request has a contract with this reference.
   */
  @Override
  public void take(
      final SignatureEvent event) throws UnknownEnvelopeException {

    final var loanRequest = ContractReference
        .loanRequestNumberOf(event.documentReference())
        .flatMap(loanRequests::lockedById)
        .filter(found -> (found.getContractEnvelopeId() == null)
            || found
                .getContractEnvelopeId()
                .equals(event.envelopeId()))
        .orElseThrow(() -> new UnknownEnvelopeException(event));

    if (loanRequest.getStatus() != LoanRequestStatus.WAITING_FOR_SIGNATURE) {
      log.info("Loan request '{}' does not wait for the customer's answer, so the event of '{}' changes nothing",
          loanRequest.getLoanRequestNumber(), event.envelopeId());
      return;
    }
    if (event.outcome() == SignatureEvent.Outcome.DECLINED) {
      loanRequest.setStatus(LoanRequestStatus.CUSTOMER_DECLINED);
      workflow.contractDeclined(loanRequest);
      log.info("The customer of loan request '{}' declined to sign: {}", loanRequest.getLoanRequestNumber(),
          event.declineReason());
      return;
    }
    loanRequest.setContractSignedAt(event.occurredAt());
    loanRequest.setStatus(LoanRequestStatus.CHECKING_CONTRACT);
    workflow.caseChanged(loanRequest);
    workflow.contractSigned(loanRequest);

    log.info("The customer of loan request '{}' signed on {}", loanRequest.getLoanRequestNumber(),
        loanRequest.signingDate());

  }

  /**
   * "Send offer expired letter": the customer did not answer in time. The envelope is voided, so
   * the customer cannot sign any more, and the customer gets the letter {@code OFFER_EXPIRED}. The
   * loan request is closed with the status which ends the case. An envelope which cannot be voided
   * was answered meanwhile, so the task fails instead of sending a letter. The reference of the letter has no round in it, so a task delivered twice sends one letter.
   *
   * @param loanRequest The loan request whose offer expired.
   */
  public void expireOffer(
      final Aggregate loanRequest) {

    final var number = loanRequest.getLoanRequestNumber();
    if (!contractSigning.voidEnvelope(loanRequest.getContractEnvelopeId())) {
      throw new IllegalStateException("The envelope '" + loanRequest.getContractEnvelopeId() + "' of loan request '"
          + number + "' was answered while its offer expired");
    }
    final var letterId = correspondence.send(new Letter(
        number + "-OFFER_EXPIRED",
        Template.OFFER_EXPIRED,
        Recipient.customer(loanRequest.getCustomerNumber()),
        loanRequest.getCustomerPreferredLanguage(),
        Map.of("loanRequestNumber", number),
        List.of()));
    loanRequest.setStatus(LoanRequestStatus.OFFER_EXPIRED);

    log.info("The offer of loan request '{}' expired, the envelope is voided and the customer got the letter '{}'",
        number, letterId);

  }

  /**
   * The process opened the user task "Check contract". It becomes a row of its own next to the
   * loan request, with both checkboxes empty.
   *
   * @param loanRequest The loan request.
   * @param taskId      The id of the user task just created.
   */
  public void checkContractOpened(
      final Aggregate loanRequest,
      final String taskId) {

    loanRequest.addTask(Task.opened(taskId, CheckContractTaskData.empty()));

    log.info("Loan request '{}' waits for the back office to check the signed contract",
        loanRequest.getLoanRequestNumber());

  }

  /**
   * The id of the open user task "Check contract" of a loan request.
   *
   * @param loanRequestNumber The number of the loan request.
   * @return The id of the task.
   * @throws BcUnknownTaskException If the loan request has no open check.
   */
  @Transactional(readOnly = true)
  public String openCheckContractTask(
      final String loanRequestNumber) {

    return loanRequests
        .findById(loanRequestNumber)
        .flatMap(loanRequest -> loanRequest
            .getTasks()
            .values()
            .stream()
            .filter(Task::isOpen)
            .filter(task -> task.holds(CheckContractTaskData.class))
            .map(Task::getTaskId)
            .findFirst())
        .orElseThrow(() -> new BcUnknownTaskException(loanRequestNumber, "checkContract"));

  }

  /**
   * What the form of "Check contract" shows.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param taskId            The id of the user task.
   * @param member            Whether the user may work on the task. Somebody else who worked on it reads it only.
   * @return The case data to read and the draft.
   * @throws BcUnknownTaskException If the loan request has no such task.
   */
  @Transactional(readOnly = true)
  public CheckContractView checkContractForm(
      final String loanRequestNumber,
      final String taskId,
      final boolean member) {

    final var loanRequest = loanRequestOf(loanRequestNumber, taskId);
    final var task = checkTaskOf(loanRequest, taskId);
    final CheckContractTaskData draft = task.getData();
    return new CheckContractView(
        loanRequest.getLoanRequestNumber(),
        loanRequest.customerName(),
        loanRequest.getAmount(),
        loanRequest.getTermMonths(),
        loanRequest.getInterestRatePercent(),
        loanRequest.getMonthlyInstalment(),
        loanRequest.getPartnerBankId(),
        loanRequest.signingDate(),
        draft.signatureMatches(),
        draft.allPagesSigned(),
        !member || !task.isOpen());

  }

  /**
   * Keeps the form of "Check contract" with the task. It changes the task only: the loan request
   * and the process know nothing about a draft.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param taskId            The id of the user task.
   * @param entry             What the clerk entered so far.
   * @param user              The user who saves.
   */
  public void saveCheckContractDraft(
      final String loanRequestNumber,
      final String taskId,
      final CheckContractEntry entry,
      final String user) {

    final var loanRequest = loanRequestOf(loanRequestNumber, taskId);
    final var task = openCheckTask(loanRequest, taskId);
    task.saveDraft(new CheckContractTaskData(entry.signatureMatches(), entry.allPagesSigned()));
    if (task.recordWork(user)) {
      workflow.taskChanged(loanRequest, taskId);
    }

  }

  /**
   * The clerk checked the signed contract: the signature matches the identity document and every
   * page is signed. The task is completed and the process goes on to send the copies.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param taskId            The id of the user task.
   * @param entry             What the clerk entered.
   * @param user              The clerk who completes the task.
   * @throws LoanRequestRefusedException If a checkbox is not set. The task stays open.
   */
  public void completeCheckContract(
      final String loanRequestNumber,
      final String taskId,
      final CheckContractEntry entry,
      final String user) {

    final var loanRequest = loanRequestOf(loanRequestNumber, taskId);
    final var task = openCheckTask(loanRequest, taskId);
    final var problems = new ArrayList<Problem>();
    if (!entry.signatureMatches()) {
      problems.add(new Problem("signatureMatches", "MISSING"));
    }
    if (!entry.allPagesSigned()) {
      problems.add(new Problem("allPagesSigned", "MISSING"));
    }
    if (!problems.isEmpty()) {
      throw new LoanRequestRefusedException(problems);
    }

    task.complete(new CheckContractTaskData(true, true), user);
    loanRequest.setLastActionBy(user);
    workflow.completeUserTask(loanRequest, taskId);

    log.info("'{}' checked the signed contract of loan request '{}'", user, loanRequestNumber);

  }

  /**
   * "Send contract copy": one copy of the contract as a letter. The process asks once per
   * recipient and one after the other: the customer, then the partner bank. The reference of the
   * letter names the number of the copy, so a second delivery of the task sends nothing again.
   *
   * @param loanRequest The loan request, with the signed contract checked.
   * @param recipient   Who gets this copy: {@link Aggregate#COPY_TO_CUSTOMER} or
   *                    {@link Aggregate#COPY_TO_PARTNER_BANK}.
   * @throws IllegalStateException If the recipient is unknown or the partner bank is missing.
   */
  public void sendCopy(
      final Aggregate loanRequest,
      final String recipient) {

    final var number = loanRequest.getLoanRequestNumber();
    final var toCustomer = Aggregate.COPY_TO_CUSTOMER.equals(recipient);
    if (!toCustomer && !Aggregate.COPY_TO_PARTNER_BANK.equals(recipient)) {
      throw new IllegalStateException("Loan request '" + number + "' has no recipient '" + recipient + "' for a copy");
    }
    if (!toCustomer && (loanRequest.getPartnerBankId() == null)) {
      throw new IllegalStateException("Loan request '" + number + "' has no partner bank to send a copy to");
    }

    final var to = toCustomer
        ? Recipient.customer(loanRequest.getCustomerNumber())
        : Recipient.partnerBank(loanRequest.getPartnerBankId());
    final var language = toCustomer ? loanRequest.getCustomerPreferredLanguage() : "en";
    final var letterId = correspondence.send(new Letter(
        number + "-CONTRACT_COPY-" + (toCustomer ? 1 : 2),
        Template.CONTRACT_COPY,
        to,
        language,
        Map.of("loanRequestNumber", number),
        List.of(new Letter.Attachment("contract.pdf", "application/pdf", ContractPdf.of(loanRequest)))));

    log.info("The copy of the contract of loan request '{}' went to {} '{}' as letter '{}'", number, to.kind(), to.id(),
        letterId);

  }

  private Aggregate loanRequestOf(
      final String loanRequestNumber,
      final String taskId) {

    return loanRequests
        .findById(loanRequestNumber)
        .filter(found -> found
            .getTasks()
            .containsKey(taskId))
        .orElseThrow(() -> new BcUnknownTaskException(loanRequestNumber, taskId));

  }

  private static Task checkTaskOf(
      final Aggregate loanRequest,
      final String taskId) {

    final var task = loanRequest
        .getTask(taskId)
        .orElseThrow(() -> new BcUnknownTaskException(loanRequest.getLoanRequestNumber(), taskId));
    if (!task.holds(CheckContractTaskData.class)) {
      throw new BcUnknownTaskException(loanRequest.getLoanRequestNumber(), taskId);
    }
    return task;

  }

  private static Task openCheckTask(
      final Aggregate loanRequest,
      final String taskId) {

    final var task = checkTaskOf(loanRequest, taskId);
    if (!task.isOpen()) {
      throw new BcTaskNotOpenException(loanRequest.getLoanRequestNumber(), taskId);
    }
    return task;

  }

}
