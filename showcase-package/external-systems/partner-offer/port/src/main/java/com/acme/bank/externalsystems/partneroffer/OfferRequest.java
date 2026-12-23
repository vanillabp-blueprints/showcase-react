package com.acme.bank.externalsystems.partneroffer;

import java.math.BigDecimal;

/**
 * What the bank asks a partner bank: to take a share of a very large loan.
 *
 * @param partnerBankId     The partner bank which is asked, for example {@code PB-NORTH}.
 * @param requestReference  The bank's reference of this request, one per loan request and partner
 *                          bank. The answer names it again.
 * @param loanRequestNumber The number of the loan request.
 * @param shareAmount       The share the partner bank shall take, half of the loan amount, in EUR.
 * @param loanAmount        The amount of the whole loan in EUR.
 * @param termMonths        The term of the loan in months.
 * @param riskClass         The risk class of the loan: {@code LOW}, {@code MEDIUM} or {@code HIGH}.
 * @param creditScore       The credit score of the customer, from 0 to 1000. The partner bank gets no
 *                          customer number, so this is all it knows about the customer.
 */
public record OfferRequest(
    String partnerBankId,
    String requestReference,
    String loanRequestNumber,
    BigDecimal shareAmount,
    BigDecimal loanAmount,
    int termMonths,
    String riskClass,
    int creditScore) {
}
