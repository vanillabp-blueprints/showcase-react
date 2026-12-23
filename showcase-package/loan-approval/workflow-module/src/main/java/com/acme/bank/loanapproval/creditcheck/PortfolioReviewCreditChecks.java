package com.acme.bank.loanapproval.creditcheck;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.externalsystems.corebanking.CoreBanking;
import com.acme.bank.externalsystems.creditrating.Inquiry;
import com.acme.bank.interaction.CreditCheckAsked;
import com.acme.bank.interaction.CreditChecks;

import lombok.extern.slf4j.Slf4j;

/**
 * How a portfolio review of {@code loan-maintenance} gets a credit check. The review hands over the
 * customer number only. The credit check reads the rest of the customer from core banking and
 * starts like for any other case which asks.
 */
@Slf4j
@Component
@Transactional
public class PortfolioReviewCreditChecks implements CreditChecks {

  @Autowired
  private CreditCheckService creditChecks;

  @Autowired
  private CreditCheckRepository knownCreditChecks;

  @Autowired
  private CoreBanking coreBanking;

  /**
   * Asks for the credit check of a loan of a portfolio review. A review which asks again for the
   * same loan gets no second credit check.
   *
   * @param asked Who asks, for which case and loan, and about whom.
   * @throws IllegalArgumentException If the kind of case is not one this module serves.
   * @throws IllegalStateException    If core banking does not know the customer.
   */
  @Override
  public void request(
      final CreditCheckAsked asked) {

    if (!CreditCheckAsked.PORTFOLIO_REVIEW.equals(asked.askedBy())) {
      throw new IllegalArgumentException("Nobody of kind '" + asked.askedBy() + "' may ask for a credit check this way");
    }
    if (knownCreditChecks.existsByAskedByAndAskingCaseNumberAndAskingCaseItem(Asker.PORTFOLIO_REVIEW, asked.caseNumber(),
        asked.loanAccountNumber())) {
      log.info("Portfolio review '{}' asked for the credit check of loan '{}' before", asked.caseNumber(),
          asked.loanAccountNumber());
      return;
    }

    final var customer = coreBanking
        .customer(asked.customerNumber())
        .orElseThrow(() -> new IllegalStateException("Core banking does not know customer '" + asked.customerNumber()
            + "' of loan '" + asked.loanAccountNumber() + "'"));
    final var creditCheckNumber = creditChecks.requested(new CreditCheckRequest(
        Asker.PORTFOLIO_REVIEW,
        asked.caseNumber(),
        asked.loanAccountNumber(),
        new Inquiry.Person(
            customer.customerNumber(),
            customer.firstName(),
            customer.lastName(),
            customer.dateOfBirth(),
            customer.address().street(),
            customer.address().postalCode(),
            customer.address().city(),
            customer.address().country()),
        "system"));

    log.info("Portfolio review '{}' waits for credit check '{}' of loan '{}'", asked.caseNumber(), creditCheckNumber,
        asked.loanAccountNumber());

  }

}
