package com.acme.bank.loanapproval;

import java.math.BigDecimal;
import java.util.List;

import com.acme.bank.loanapproval.model.ApprovalDecision;
import com.acme.bank.loanapproval.model.DocumentHandedIn;
import com.acme.bank.loanapproval.model.Recommendation;
import com.acme.bank.loanapproval.model.RiskClass;

/**
 * What the form of "Approve loan" shows: everything of "Assess risk", the risk assessment with
 * who did it, and the draft of the decision.
 *
 * @param loanRequestNumber The number of the loan request.
 * @param customerName      First and last name of the customer.
 * @param amount            The amount in EUR.
 * @param termMonths        The term in months.
 * @param purpose           What the customer wants the money for.
 * @param score             The credit score from 0 to 1000.
 * @param riskClass         The class the decision table gave.
 * @param documents         The documents with the results of their checks.
 * @param recommendation    What the analyst recommended.
 * @param collateral        The collateral of the analyst.
 * @param comment           The comment of the analyst.
 * @param assessedBy        The analyst, empty if nobody assessed the risk.
 * @param readOnly          True if this user must not decide: the analyst or the requester.
 * @param decision          The draft of the decision.
 * @param reason            The draft of the reason.
 */
public record ApproveLoanView(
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
    String assessedBy,
    boolean readOnly,
    ApprovalDecision decision,
    String reason) {
}
