package com.acme.bank.loanapproval.overdraft;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.externalsystems.corebanking.CoreBanking;
import com.acme.bank.externalsystems.corebanking.Customer;
import com.acme.bank.externalsystems.correspondence.Correspondence;
import com.acme.bank.externalsystems.correspondence.Letter;
import com.acme.bank.externalsystems.correspondence.Recipient;
import com.acme.bank.externalsystems.correspondence.Template;
import com.acme.bank.externalsystems.creditrating.Inquiry;
import com.acme.bank.loanapproval.LoanRequestRefusedException;
import com.acme.bank.loanapproval.LoanRequestRefusedException.Problem;
import com.acme.bank.loanapproval.creditcheck.Asker;
import com.acme.bank.loanapproval.creditcheck.CreditCheckRequest;
import com.acme.bank.loanapproval.creditcheck.CreditCheckService;

import lombok.extern.slf4j.Slf4j;

/**
 * The business code of the overdraft request. It never touches VanillaBP: the process is reached
 * through {@link OverdraftWorkflow}, and the BPMS reaches it through {@link OverdraftTaskHandler}.
 */
@Slf4j
@Service
@Transactional
public class OverdraftService {

  @Autowired
  private CoreBanking coreBanking;

  @Autowired
  private Correspondence correspondence;

  @Autowired
  private OverdraftCounters counters;

  @Autowired
  private OverdraftRequestRepository overdraftRequests;

  @Autowired
  private OverdraftWorkflow workflow;

  @Autowired
  private CreditCheckService creditChecks;

  @Autowired
  private Clock clock;

  /**
   * An advisor requests an overdraft for a current account of a customer. The bank reads the
   * customer, gives the request its number and starts the process at "Overdraft requested".
   *
   * @param form What the advisor typed.
   * @return The number of the new overdraft request.
   * @throws LoanRequestRefusedException If a value is wrong. Nothing is created then.
   */
  public String request(
      final OverdraftForm form) {

    final var problems = new ArrayList<>(OverdraftLimitRules.problemsOf(form));
    // Core banking is asked only for a number which has the right format.
    final var numberIsWellFormed = problems
        .stream()
        .noneMatch(problem -> OverdraftLimitRules.CUSTOMER_NUMBER.equals(problem.field()));
    final var customer = numberIsWellFormed
        ? coreBanking.customer(form.customerNumber())
        : Optional.<Customer>empty();
    if (numberIsWellFormed && customer.isEmpty()) {
      problems.add(new Problem(OverdraftLimitRules.CUSTOMER_NUMBER, "UNKNOWN"));
    }
    final var accountIsGiven = problems
        .stream()
        .noneMatch(problem -> OverdraftLimitRules.CURRENT_ACCOUNT.equals(problem.field()));
    if (accountIsGiven && customer.isPresent() && !OverdraftLimitRules.isAccountOf(customer.get(), form.currentAccount())) {
      problems.add(new Problem(OverdraftLimitRules.CURRENT_ACCOUNT, "NOT_OF_THE_CUSTOMER"));
    }
    if (!problems.isEmpty()) {
      throw new LoanRequestRefusedException(problems);
    }

    final var requestedAt = OffsetDateTime.now(clock);
    final var known = customer.get();
    final var overdraftRequest = OverdraftRequest
        .builder()
        .overdraftRequestNumber(nextNumber(requestedAt.getYear()))
        .status(OverdraftStatus.CREDIT_CHECK)
        .requestedBy(form.requestedBy())
        .lastActionBy(form.requestedBy())
        .requestedAt(requestedAt)
        .customerNumber(known.customerNumber())
        .customerFirstName(known.firstName())
        .customerLastName(known.lastName())
        .customerDateOfBirth(known.dateOfBirth())
        .customerStreet(known.address().street())
        .customerPostalCode(known.address().postalCode())
        .customerCity(known.address().city())
        .customerCountry(known.address().country())
        .customerPhone(known.phone())
        .customerPreferredLanguage(known.preferredLanguage())
        .advisor(known.advisor())
        .currentAccount(form.currentAccount())
        .requestedLimit(form.requestedLimit())
        .build();

    workflow.requested(overdraftRequest);

    log.info("Overdraft request '{}' of customer '{}' for {} EUR was taken from '{}'",
        overdraftRequest.getOverdraftRequestNumber(), overdraftRequest.getCustomerNumber(), form.requestedLimit(),
        form.requestedBy());

    return overdraftRequest.getOverdraftRequestNumber();

  }

  /**
   * "Request credit check": the overdraft request asks for a credit check, a case of its own, and
   * from now on it waits for the result. A second delivery of the task asks nothing: the credit
   * check exists already.
   *
   * @param overdraftRequest The overdraft request.
   */
  public void requestCreditCheck(
      final OverdraftRequest overdraftRequest) {

    if (overdraftRequest.getCreditCheckNumber() != null) {
      log.info("Overdraft request '{}' asked for credit check '{}' before", overdraftRequest.getOverdraftRequestNumber(),
          overdraftRequest.getCreditCheckNumber());
      return;
    }

    final var creditCheckNumber = creditChecks.requested(new CreditCheckRequest(
        Asker.OVERDRAFT_REQUEST,
        overdraftRequest.getOverdraftRequestNumber(),
        new Inquiry.Person(
            overdraftRequest.getCustomerNumber(),
            overdraftRequest.getCustomerFirstName(),
            overdraftRequest.getCustomerLastName(),
            overdraftRequest.getCustomerDateOfBirth(),
            overdraftRequest.getCustomerStreet(),
            overdraftRequest.getCustomerPostalCode(),
            overdraftRequest.getCustomerCity(),
            overdraftRequest.getCustomerCountry()),
        overdraftRequest.getLastActionBy()));
    overdraftRequest.setCreditCheckNumber(creditCheckNumber);

    log.info("Overdraft request '{}' waits for credit check '{}'", overdraftRequest.getOverdraftRequestNumber(),
        creditCheckNumber);

  }

  /**
   * The decision table decided the share of the requested limit. The granted limit is that share,
   * rounded down to full steps. A limit below the smallest one is no limit: the request has no
   * granted limit then, even though the table found a share.
   *
   * @param overdraftRequest The overdraft request.
   * @param sharePercent     The share the decision table gave, from 0 to 100.
   */
  public void limitDecided(
      final OverdraftRequest overdraftRequest,
      final int sharePercent) {

    final var limit = OverdraftLimitRules.grantedLimit(overdraftRequest.getRequestedLimit(), sharePercent);
    overdraftRequest.setSharePercent(sharePercent);
    overdraftRequest.setGrantedLimit(OverdraftLimitRules.isGranted(limit) ? limit : null);

    log.info("Overdraft request '{}' with the score {} and {} EUR requested gets {} percent: {}",
        overdraftRequest.getOverdraftRequestNumber(), overdraftRequest.getScore(), overdraftRequest.getRequestedLimit(),
        sharePercent, overdraftRequest.isLimitGranted() ? limit + " EUR" : "no limit");

  }

  /**
   * "Set limit in core banking": the granted limit is set on the current account. The number of the
   * overdraft request is the reference, so a task which is delivered twice sets the limit once.
   *
   * @param overdraftRequest The overdraft request with a granted limit.
   */
  public void setLimit(
      final OverdraftRequest overdraftRequest) {

    coreBanking.setOverdraftLimit(overdraftRequest.getCurrentAccount(), overdraftRequest.getGrantedLimit(),
        overdraftRequest.getOverdraftRequestNumber());

    log.info("The limit of '{}' is {} EUR for overdraft request '{}'", overdraftRequest.getCurrentAccount(),
        overdraftRequest.getGrantedLimit(), overdraftRequest.getOverdraftRequestNumber());

  }

  /**
   * "Send confirmation letter": the customer gets the letter {@code OVERDRAFT_CONFIRMED} in the
   * language of the customer, and the case ends with the status "Limit set". The reference of the
   * letter has no round in it: an overdraft is confirmed once, so a task which the BPMS delivers
   * twice sends one letter.
   *
   * @param overdraftRequest The overdraft request whose limit is set.
   */
  public void confirm(
      final OverdraftRequest overdraftRequest) {

    final var number = overdraftRequest.getOverdraftRequestNumber();
    final var letterId = correspondence.send(new Letter(
        number + "-OVERDRAFT_CONFIRMED",
        Template.OVERDRAFT_CONFIRMED,
        Recipient.customer(overdraftRequest.getCustomerNumber()),
        overdraftRequest.getCustomerPreferredLanguage(),
        Map.of(
            "overdraftRequestNumber", number,
            "currentAccount", overdraftRequest.getCurrentAccount(),
            "grantedLimit", overdraftRequest.getGrantedLimit()),
        List.of()));

    end(overdraftRequest, OverdraftStatus.LIMIT_SET);

    log.info("Overdraft request '{}' has its limit set, the customer got the letter '{}'", number, letterId);

  }

  /**
   * "Send rejection letter": the customer gets the letter {@code OVERDRAFT_REJECTED}, and the case
   * ends with the status "Rejected". It has no granted limit.
   *
   * @param overdraftRequest The overdraft request which is rejected.
   */
  public void reject(
      final OverdraftRequest overdraftRequest) {

    final var number = overdraftRequest.getOverdraftRequestNumber();
    final var letterId = correspondence.send(new Letter(
        number + "-OVERDRAFT_REJECTED",
        Template.OVERDRAFT_REJECTED,
        Recipient.customer(overdraftRequest.getCustomerNumber()),
        overdraftRequest.getCustomerPreferredLanguage(),
        Map.of("overdraftRequestNumber", number),
        List.of()));

    overdraftRequest.setGrantedLimit(null);
    end(overdraftRequest, OverdraftStatus.REJECTED);

    log.info("Overdraft request '{}' is rejected, the customer got the letter '{}'", number, letterId);

  }

  /**
   * The overdraft request as the case page shows it.
   *
   * @param overdraftRequestNumber The number of the overdraft request.
   * @return What the page shows.
   * @throws UnknownOverdraftRequestException If there is no such overdraft request.
   */
  @Transactional(readOnly = true)
  public OverdraftView caseOf(
      final String overdraftRequestNumber) {

    final var overdraftRequest = overdraftRequests
        .findById(overdraftRequestNumber)
        .orElseThrow(() -> new UnknownOverdraftRequestException(overdraftRequestNumber));
    return new OverdraftView(
        overdraftRequest.getOverdraftRequestNumber(),
        overdraftRequest.customerName(),
        overdraftRequest.getCustomerNumber(),
        overdraftRequest.getCurrentAccount(),
        overdraftRequest.getRequestedLimit(),
        overdraftRequest.getCreditScore(),
        overdraftRequest.getGrantedLimit(),
        overdraftRequest.getStatus());

  }

  private void end(
      final OverdraftRequest overdraftRequest,
      final OverdraftStatus status) {

    overdraftRequest.setStatus(status);
    if (overdraftRequest.getFinishedAt() == null) {
      overdraftRequest.setFinishedAt(OffsetDateTime.now(clock));
    }

  }

  /**
   * The next number of an overdraft request, for example {@code OD-2026-000042}. The counter of the
   * year is locked until the end of the transaction, so two requests never get the same number.
   */
  private String nextNumber(
      final int year) {

    final var counter = counters
        .lockedFor(year)
        .orElseGet(() -> new OverdraftCounter(year, 0));
    counter.setTaken(counter.getTaken() + 1);
    counters.saveAndFlush(counter);
    return String.format("OD-%d-%06d", year, counter.getTaken());

  }

}
