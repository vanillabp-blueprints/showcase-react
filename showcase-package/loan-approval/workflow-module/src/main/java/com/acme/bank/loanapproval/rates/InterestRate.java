package com.acme.bank.loanapproval.rates;

import java.math.BigDecimal;

import com.acme.bank.loanapproval.model.RiskClass;

import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

/**
 * The rate treasury publishes for one risk class and one band of terms.
 *
 * @param riskClass       The risk class the rate is for.
 * @param termFromMonths  The shortest term of the band, in months.
 * @param termToMonths    The longest term of the band, in months.
 * @param ratePercent     The yearly rate in percent, for example 5.40.
 */
@Embeddable
public record InterestRate(
    @Enumerated(EnumType.STRING) RiskClass riskClass,
    int termFromMonths,
    int termToMonths,
    BigDecimal ratePercent) {

  /**
   * Whether this rate is the one for a loan.
   *
   * @param loanRiskClass The risk class of the loan.
   * @param termMonths    The term of the loan in months.
   * @return True if the class is the same and the term lies in the band.
   */
  public boolean isFor(
      final RiskClass loanRiskClass,
      final int termMonths) {

    return (riskClass == loanRiskClass) && (termMonths >= termFromMonths) && (termMonths <= termToMonths);

  }

}
