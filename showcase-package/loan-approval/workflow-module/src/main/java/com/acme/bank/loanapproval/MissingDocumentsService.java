package com.acme.bank.loanapproval;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.externalsystems.correspondence.Correspondence;
import com.acme.bank.externalsystems.correspondence.Letter;
import com.acme.bank.externalsystems.correspondence.Recipient;
import com.acme.bank.externalsystems.correspondence.Template;
import com.acme.bank.loanapproval.config.LoanApprovalProperties;
import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.DocumentHandedIn;
import com.acme.bank.loanapproval.model.DocumentType;
import com.acme.bank.loanapproval.model.LoanRequestStatus;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the documents which are missing or were rejected: the letter which asks the
 * customer for them, the wait, and the closing letter when nobody hands them in. It never touches
 * VanillaBP: the process is reached through {@link Workflow}, and the BPMS reaches it through
 * {@link WorkflowTaskHandler}. The registration of new documents is an action of the case page and
 * lies in {@link CaseService}.
 */
@Slf4j
@Service
@Transactional
public class MissingDocumentsService {

  @Autowired
  private Correspondence correspondence;

  @Autowired
  private LoanApprovalProperties properties;

  @Autowired
  private Workflow workflow;

  @Autowired
  private Clock clock;

  /**
   * The document check found documents missing or rejected. The customer is asked for them, the
   * status says that the bank waits, and the timer "14 days" gets its moment from the loan request.
   * The reference of the letter carries the round of the check, so a task which the BPMS delivers
   * twice sends one letter.
   *
   * @param loanRequest The loan request.
   */
  public void request(
      final Aggregate loanRequest) {

    final var number = loanRequest.getLoanRequestNumber();
    final var deadline = OffsetDateTime
        .now(clock)
        .plus(properties.missingDocumentsWithin());
    final var data = new HashMap<String, Object>();
    data.put("loanRequestNumber", number);
    data.put("missingDocumentTypes", loanRequest
        .missingDocumentTypes()
        .stream()
        .map(DocumentType::name)
        .toList());
    data.put("rejectedDocuments", rejectedDocumentsOf(loanRequest));
    data.put("deadline", deadline
        .toLocalDate()
        .toString());
    final var letterId = correspondence.send(new Letter(
        number + "-MISSING_DOCUMENTS_REQUESTED-" + loanRequest.getDocumentCheckRounds(),
        Template.MISSING_DOCUMENTS_REQUESTED,
        Recipient.customer(loanRequest.getCustomerNumber()),
        loanRequest.getCustomerPreferredLanguage(),
        data,
        List.of()));

    loanRequest.setStatus(LoanRequestStatus.WAITING_FOR_DOCUMENTS);
    loanRequest.setDocumentsDeadlineAt(deadline);
    workflow.caseChanged(loanRequest);

    log.info("Loan request '{}' asked the customer for documents with the letter '{}' and waits until {}", number,
        letterId, deadline);

  }

  /**
   * The customer did not hand in the documents in time. The customer gets the closing letter and
   * the loan request is incomplete, which ends the case.
   *
   * @param loanRequest The loan request.
   */
  public void close(
      final Aggregate loanRequest) {

    final var number = loanRequest.getLoanRequestNumber();
    final var letterId = correspondence.send(new Letter(
        number + "-LOAN_REQUEST_CLOSED_INCOMPLETE",
        Template.LOAN_REQUEST_CLOSED_INCOMPLETE,
        Recipient.customer(loanRequest.getCustomerNumber()),
        loanRequest.getCustomerPreferredLanguage(),
        Map.of("loanRequestNumber", number),
        List.of()));

    loanRequest.setStatus(LoanRequestStatus.INCOMPLETE);

    log.info("Loan request '{}' is incomplete, the customer got the letter '{}'", number, letterId);

  }

  private static List<Map<String, String>> rejectedDocumentsOf(
      final Aggregate loanRequest) {

    final var rejected = new ArrayList<Map<String, String>>();
    for (final DocumentHandedIn document : loanRequest.rejectedDocumentsToReplace()) {
      final var entry = new HashMap<String, String>();
      entry.put("documentType", document
          .documentType()
          .name());
      entry.put("archiveReference", document.archiveReference());
      entry.put("reason", document
          .reason()
          .name());
      if ((document.note() != null) && !document.note().isBlank()) {
        entry.put("note", document.note());
      }
      rejected.add(entry);
    }
    return rejected;

  }

}
