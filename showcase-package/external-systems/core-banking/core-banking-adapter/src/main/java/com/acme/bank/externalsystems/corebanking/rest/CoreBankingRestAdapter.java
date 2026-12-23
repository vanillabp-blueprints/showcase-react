package com.acme.bank.externalsystems.corebanking.rest;

import java.math.BigDecimal;
import java.util.Optional;

import org.springframework.web.client.HttpClientErrorException;

import com.acme.bank.externalsystems.corebanking.CoreBanking;
import com.acme.bank.externalsystems.corebanking.Customer;
import com.acme.bank.externalsystems.corebanking.LoanAccount;
import com.acme.bank.externalsystems.corebanking.LoanPayout;
import com.acme.bank.externalsystems.corebanking.api.client.CoreBankingClient;
import com.acme.bank.externalsystems.corebanking.api.client.model.Problem;

/**
 * The core banking over REST: the port implemented with the generated client.
 */
public class CoreBankingRestAdapter implements CoreBanking {

  private final CoreBankingClient client;

  public CoreBankingRestAdapter(
      final CoreBankingClient client) {

    this.client = client;

  }

  @Override
  public Optional<Customer> customer(
      final String customerNumber) {

    try {

      final var found = client.getCustomer(customerNumber);
      final var address = found.address();
      return Optional.of(new Customer(
          found.customerNumber(),
          found.firstName(),
          found.lastName(),
          found.dateOfBirth(),
          found.phone(),
          found.email(),
          found
              .preferredLanguage()
              .getValue(),
          new Customer.Address(address.street(), address.postalCode(), address.city(), address.country()),
          found.advisor(),
          found
              .currentAccounts()
              .stream()
              .map(account -> account.iban())
              .toList()));

    } catch (HttpClientErrorException.NotFound unknown) {

      return Optional.empty();

    }

  }

  /**
   * Core banking answers 201 for a new loan account and 200 for a payout it made before, with the
   * same body, so the caller cannot tell them apart and does not need to.
   */
  @Override
  public LoanAccount payOutLoan(
      final LoanPayout payout) {

    final var request = new com.acme.bank.externalsystems.corebanking.api.client.model.LoanPayout(
        payout.loanRequestNumber(),
        payout.customerNumber(),
        payout.amount(),
        com.acme.bank.externalsystems.corebanking.api.client.model.LoanPayout.CurrencyEnum.EUR,
        payout.termMonths(),
        payout.interestRatePercent(),
        payout.monthlyInstalment(),
        payout.payoutIban(),
        (payout.partnerBankId() == null)
            ? null
            : com.acme.bank.externalsystems.corebanking.api.client.model.LoanPayout.PartnerBankIdEnum
                .fromValue(payout.partnerBankId()));
    try {

      final var opened = client.payOutLoan(request);
      return new LoanAccount(opened.loanAccountNumber(), opened.loanRequestNumber(), opened.paidOutAt());

    } catch (HttpClientErrorException.NotFound | HttpClientErrorException.BadRequest refused) {

      throw new IllegalArgumentException(detailOf(refused), refused);

    }

  }

  @Override
  public void setOverdraftLimit(
      final String iban,
      final BigDecimal limit,
      final String reference) {

    try {

      client.setOverdraftLimit(iban, new com.acme.bank.externalsystems.corebanking.api.client.model.OverdraftLimit(
          limit,
          com.acme.bank.externalsystems.corebanking.api.client.model.OverdraftLimit.CurrencyEnum.EUR,
          reference));

    } catch (HttpClientErrorException.NotFound | HttpClientErrorException.BadRequest refused) {

      throw new IllegalArgumentException(detailOf(refused), refused);

    }

  }

  private static String detailOf(
      final HttpClientErrorException answer) {

    final var problem = answer.getResponseBodyAs(Problem.class);
    return (problem == null) || (problem.detail() == null)
        ? answer.getStatusText()
        : problem.detail();

  }

}
