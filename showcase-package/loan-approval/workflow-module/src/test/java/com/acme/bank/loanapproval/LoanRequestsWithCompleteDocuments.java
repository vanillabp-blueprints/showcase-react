package com.acme.bank.loanapproval;

import static org.awaitility.Awaitility.await;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;

import com.acme.bank.loanapproval.StoredLoanRequests.StoredTask;
import com.acme.bank.loanapproval.api.client.model.CallCustomerInput;
import com.acme.bank.loanapproval.api.client.model.CheckDocumentInput;
import com.acme.bank.loanapproval.api.client.model.DocumentDecision;
import com.acme.bank.loanapproval.api.client.model.DocumentHandedIn;
import com.acme.bank.loanapproval.api.client.model.DocumentType;
import com.acme.bank.loanapproval.api.client.model.LoanRequest;

/**
 * Brings a loan request through the steps of the people before the credit check: an advisor
 * requests the loan and confirms the call, the back office accepts every document. The tests of
 * the steps after that start here.
 */
final class LoanRequestsWithCompleteDocuments {

  private static final DocumentHandedIn IDENTITY = new DocumentHandedIn(DocumentType.IDENTITY_DOCUMENT, "ARC-2001");

  private static final DocumentHandedIn INCOME = new DocumentHandedIn(DocumentType.PROOF_OF_INCOME, "ARC-2002");

  private static final DocumentHandedIn BANK_STATEMENTS = new DocumentHandedIn(DocumentType.BANK_STATEMENTS, "ARC-2003");

  private static final DocumentHandedIn COLLATERAL = new DocumentHandedIn(DocumentType.COLLATERAL_DOCUMENT, "ARC-2004");

  private final StoredLoanRequests stored;

  private final int port;

  LoanRequestsWithCompleteDocuments(
      final StoredLoanRequests stored,
      final int port) {

    this.stored = stored;
    this.port = port;

  }

  /**
   * Alice requests a loan of 4,000.00 EUR, confirms the call, and the back office accepts both
   * documents.
   *
   * @param customerNumber The customer the loan is for.
   * @return The number of the loan request, which goes on to the credit check.
   */
  String of(
      final String customerNumber) {

    return of(customerNumber, new BigDecimal("4000.00"));

  }

  /**
   * As {@link #of(String)}, for a loan of another amount. From 10,000.00 EUR on the loan needs the
   * bank statements as well, from 100,000.00 EUR on a collateral document too, and the back office
   * accepts them.
   *
   * @param customerNumber The customer the loan is for.
   * @param amount         The amount in EUR.
   * @return The number of the loan request, which goes on to the credit check.
   */
  String of(
      final String customerNumber,
      final BigDecimal amount) {

    final var documents = (amount.compareTo(new BigDecimal("100000.00")) >= 0)
        ? List.of(IDENTITY, INCOME, BANK_STATEMENTS, COLLATERAL)
        : (amount.compareTo(new BigDecimal("10000.00")) >= 0)
            ? List.of(IDENTITY, INCOME, BANK_STATEMENTS)
            : List.of(IDENTITY, INCOME);
    final var number = CockpitUsers
        .callingAs("alice", port)
        .requestLoan(new LoanRequest("alice", customerNumber, amount, 24, "A new bike", documents))
        .loanRequestNumber();
    await()
        .atMost(Duration.ofMinutes(1))
        .until(() -> stored.tasksOf(number)
            .stream()
            .anyMatch(StoredTask::open));
    final var call = stored.tasksOf(number)
        .stream()
        .filter(StoredTask::open)
        .findFirst()
        .orElseThrow()
        .taskId();
    CockpitUsers
        .callingAs("alice", port)
        .completeCallCustomer(number, call, new CallCustomerInput(true));
    final var backOffice = CockpitUsers.callingAs("frank", port);
    await()
        .atMost(Duration.ofMinutes(1))
        .pollInterval(Duration.ofMillis(200))
        .until(() -> backOffice
            .openCheckDocuments(number)
            .size() == documents.size());
    for (final var check : backOffice.openCheckDocuments(number)) {
      backOffice.completeCheckDocument(number, check.taskId(), new CheckDocumentInput(DocumentDecision.ACCEPT, null, null));
    }
    return number;

  }

}
