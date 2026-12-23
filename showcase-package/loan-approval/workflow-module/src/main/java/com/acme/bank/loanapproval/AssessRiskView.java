package com.acme.bank.loanapproval;

import java.math.BigDecimal;
import java.util.List;

import com.acme.bank.loanapproval.model.DocumentHandedIn;
import com.acme.bank.loanapproval.model.Recommendation;
import com.acme.bank.loanapproval.model.RiskClass;

/**
 * What the form of "Assess risk" shows: the case data to read, and the draft of the three fields.
 *
 * @param loanRequestNumber The number of the loan request.
 * @param customerName      First and last name of the customer.
 * @param amount            The amount in EUR.
 * @param termMonths        The term in months.
 * @param purpose           What the customer wants the money for.
 * @param score             The credit score from 0 to 1000.
 * @param riskClass         The class the decision table gave.
 * @param documents         The documents with the results of their checks.
 * @param recommendation    The draft of the recommendation.
 * @param collateral        The draft of the collateral.
 * @param comment           The draft of the comment.
 * @param readOnly True if the task is done or the user only reads it: the form shows everything and no buttons.
 */
public record AssessRiskView(
    String loanRequestNumber,
    String customerName,
    BigDecimal amount,
    int termMonths,
    String purpose,
    int score,
    RiskClass riskClass,
    List<DocumentHandedIn> documents,
    Recommendation recommendation,
    String collateral,
    String comment,
    boolean readOnly) {
}
