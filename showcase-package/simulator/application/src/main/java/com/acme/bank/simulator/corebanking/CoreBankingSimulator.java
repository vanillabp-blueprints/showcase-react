package com.acme.bank.simulator.corebanking;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.acme.bank.externalsystems.corebanking.api.server.DefaultApi;
import com.acme.bank.externalsystems.corebanking.api.server.model.Customer;
import com.acme.bank.externalsystems.corebanking.api.server.model.Customer.PreferredLanguageEnum;
import com.acme.bank.externalsystems.corebanking.api.server.model.CustomerAddress;
import com.acme.bank.externalsystems.corebanking.api.server.model.CustomerCurrentAccountsInner;
import com.acme.bank.externalsystems.corebanking.api.server.model.LoanAccount;
import com.acme.bank.externalsystems.corebanking.api.server.model.LoanPayout;
import com.acme.bank.externalsystems.corebanking.api.server.model.OverdraftLimit;
import com.acme.bank.externalsystems.corebanking.api.server.model.OverdraftLimitSet;

/**
 * The simulated core banking. It knows the eight test customers of the business requirement and
 * answers like the real system: the same paths, the same answers, a problem detail for a customer
 * it does not know.
 *
 * <p>
 * The interface comes from {@link DefaultApi}, generated from {@code core-banking.yaml}. Paying
 * out a loan is played: the first call for a loan request opens its loan account (201), every
 * later call gets the same account (200). Setting an overdraft limit is played too: the account must
 * exist, and the same reference sets it once.
 * </p>
 */
@RestController
public class CoreBankingSimulator implements DefaultApi {

  @Autowired
  private LoanPayouts payouts;

  @Autowired
  private OverdraftLimits overdraftLimits;

  private static final Map<String, Customer> CUSTOMERS = Map.of(
      "C-100001", customer("C-100001", "Jane", "Roe", "alice", 1),
      "C-100002", customer("C-100002", "John", "Signing", "alice", 2),
      "C-100003", customer("C-100003", "Jack", "Nosign", "alice", 3),
      "C-100004", customer("C-100004", "Jim", "Avoidance", "alice", 4),
      "C-100005", customer("C-100005", "Paula", "Slow", "alice", 5),
      "C-100006", customer("C-100006", "Rita", "Low", "alice", 6),
      "C-100007", customer("C-100007", "Mark", "Medium", "erin", 7),
      "C-100008", customer("C-100008", "Nora", "Nopartner", "alice", 8));

  private static Customer customer(
      final String customerNumber,
      final String firstName,
      final String lastName,
      final String advisor,
      final int index) {

    return new Customer(
        customerNumber,
        firstName,
        lastName,
        LocalDate.of(1980 + index, index, 10 + index),
        "+43 1 5550 100" + index,
        firstName.toLowerCase() + "." + lastName.toLowerCase() + "@example.org",
        // The even customers prefer German, so both languages of the letters are in the test data.
        index % 2 == 0
            ? PreferredLanguageEnum.DE
            : PreferredLanguageEnum.EN,
        new CustomerAddress("Lindengasse " + (10 + index), "1070", "Vienna", "AT"),
        advisor,
        List.of(new CustomerCurrentAccountsInner("AT61190430023457320" + index, java.math.BigDecimal.ZERO)));

  }

  @Override
  public ResponseEntity<Customer> getCustomer(
      final String customerNumber) {

    final var found = CUSTOMERS.get(customerNumber);
    if (found == null) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Customer " + customerNumber + " does not exist.");
    }
    return ResponseEntity.ok(found);

  }

  @Override
  public ResponseEntity<LoanAccount> payOutLoan(
      final LoanPayout loanPayout) {

    final var customer = CUSTOMERS.get(loanPayout.customerNumber());
    if (customer == null) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND,
          "Customer " + loanPayout.customerNumber() + " does not exist.");
    }
    final var ibanBelongsToTheCustomer = customer
        .currentAccounts()
        .stream()
        .anyMatch(account -> account
            .iban()
            .equals(loanPayout.payoutIban()));
    if (!ibanBelongsToTheCustomer) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The IBAN does not belong to the customer.");
    }

    final var accepted = payouts.accept(loanPayout);
    final var payout = accepted.payout();
    final var account = new LoanAccount(payout.loanAccountNumber, loanPayout.loanRequestNumber(), payout.paidOutAt);
    return accepted.isNew()
        ? ResponseEntity
            .status(HttpStatus.CREATED)
            .body(account)
        : ResponseEntity.ok(account);

  }

  @Override
  public ResponseEntity<OverdraftLimitSet> setOverdraftLimit(
      final String iban,
      final OverdraftLimit overdraftLimit) {

    final var accountExists = CUSTOMERS
        .values()
        .stream()
        .flatMap(customer -> customer
            .currentAccounts()
            .stream())
        .anyMatch(account -> account
            .iban()
            .equals(iban));
    if (!accountExists) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Current account " + iban + " does not exist.");
    }
    if ((overdraftLimit.limit() == null) || (overdraftLimit.limit().signum() < 0)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The limit is not a number from 0 on.");
    }

    final var set = overdraftLimits.set(iban, overdraftLimit);
    return ResponseEntity.ok(new OverdraftLimitSet(iban, set.request.limit(), "EUR", set.request.reference(), set.setAt));

  }

}
