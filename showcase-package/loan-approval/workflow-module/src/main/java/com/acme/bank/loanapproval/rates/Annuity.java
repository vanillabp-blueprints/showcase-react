package com.acme.bank.loanapproval.rates;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;

/**
 * The monthly instalment of a loan: {@code amount * r / (1 - (1 + r)^-n)} with
 * {@code r = rate / 12 / 100} and {@code n} the term in months, rounded half up to the cent.
 */
public final class Annuity {

  /** Enough digits that rounding to the cent never depends on the last digit of the power. */
  private static final MathContext PRECISION = new MathContext(40, RoundingMode.HALF_UP);

  private static final BigDecimal MONTHS_PER_YEAR_TIMES_100 = new BigDecimal(1200);

  private Annuity() {
  }

  /**
   * Computes the instalment.
   *
   * @param amount      The amount of the loan.
   * @param ratePercent The yearly rate in percent, for example 5.40.
   * @param termMonths  The term in months.
   * @return The monthly instalment with two decimals.
   */
  public static BigDecimal monthlyInstalment(
      final BigDecimal amount,
      final BigDecimal ratePercent,
      final int termMonths) {

    if (ratePercent.signum() == 0) {
      return amount.divide(BigDecimal.valueOf(termMonths), 2, RoundingMode.HALF_UP);
    }
    final var monthlyRate = ratePercent.divide(MONTHS_PER_YEAR_TIMES_100, PRECISION);
    final var growth = BigDecimal.ONE
        .add(monthlyRate)
        .pow(termMonths, PRECISION);
    final var discount = BigDecimal.ONE.divide(growth, PRECISION);
    return amount
        .multiply(monthlyRate)
        .divide(BigDecimal.ONE.subtract(discount), PRECISION)
        .setScale(2, RoundingMode.HALF_UP);

  }

}
