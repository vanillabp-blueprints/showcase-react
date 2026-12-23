package com.acme.bank.loanapproval;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import com.acme.bank.loanapproval.model.ApprovalDecision;
import com.acme.bank.loanapproval.model.DocumentHandedIn;
import com.acme.bank.loanapproval.model.PartnerAnswerStatus;
import com.acme.bank.loanapproval.model.Recommendation;
import com.acme.bank.loanapproval.model.RiskClass;

/**
 * What the case page shows about a loan request, and what the user who looks at it may do.
 *
 * @param loanRequestNumber  The number of the loan request.
 * @param customerName       First and last name of the customer.
 * @param customerNumber     The number of the customer in core banking.
 * @param customerPhone      The phone number of the customer.
 * @param advisor            The user name of the advisor of the case.
 * @param amount             The amount in EUR.
 * @param termMonths         The term in months.
 * @param purpose            What the customer wants the money for.
 * @param status             Where the loan request stands.
 * @param promisedAnswerDate By when the bank promised an answer.
 * @param creditScore        The score from 0 to 1000, empty until the credit check reported it.
 * @param riskClass          The risk class, empty until the decision table decided it.
 * @param documents          The documents of the loan request with the result of their check, once there is one.
 * @param interestRatePercent The yearly rate in percent of the offer, empty until the offer is prepared.
 * @param monthlyInstalment  The monthly instalment of the offer, empty until the offer is prepared.
 * @param signedOn           The day the customer signed, empty until then.
 * @param withdrawalPeriodEndsAt When the withdrawal period is over, empty until the loan waits for it.
 * @param loanAccountNumber  The loan account, empty until the loan is paid out.
 * @param paidOutAt          When the loan was paid out, empty until then.
 * @param riskAssessment     The result of the risk assessment, empty until an analyst completed it.
 * @param approval           The decision of the approver, empty until an approver completed it.
 * @param partnerAnswers     What each partner bank answered, a row per partner bank asked.
 * @param allowedActions     The actions the user may do now, in the order the page shows them.
 */
public record CaseView(
    String loanRequestNumber,
    String customerName,
    String customerNumber,
    String customerPhone,
    String advisor,
    BigDecimal amount,
    int termMonths,
    String purpose,
    com.acme.bank.loanapproval.model.LoanRequestStatus status,
    LocalDate promisedAnswerDate,
    Integer creditScore,
    RiskClass riskClass,
    List<DocumentHandedIn> documents,
    BigDecimal interestRatePercent,
    BigDecimal monthlyInstalment,
    LocalDate signedOn,
    OffsetDateTime withdrawalPeriodEndsAt,
    String loanAccountNumber,
    OffsetDateTime paidOutAt,
    RiskAssessmentResult riskAssessment,
    ApprovalResult approval,
    List<PartnerAnswerRow> partnerAnswers,
    List<CaseAction> allowedActions) {

  /**
   * What the risk analyst decided.
   *
   * @param assessedBy     The user who completed "Assess risk".
   * @param assessedAt     When.
   * @param recommendation What the analyst recommends.
   * @param collateral     What secures the loan, free text, or nothing.
   * @param comment        Why, free text, or nothing.
   */
  public record RiskAssessmentResult(
      String assessedBy,
      OffsetDateTime assessedAt,
      Recommendation recommendation,
      String collateral,
      String comment) {
  }

  /**
   * What the approver decided.
   *
   * @param decidedBy The user who completed "Approve loan".
   * @param decidedAt When.
   * @param decision  Approve or reject.
   * @param reason    Why, free text, or nothing.
   */
  public record ApprovalResult(
      String decidedBy,
      OffsetDateTime decidedAt,
      ApprovalDecision decision,
      String reason) {
  }

  /**
   * What one partner bank did with the request.
   *
   * @param partnerBankId        The partner bank, for example {@code PB-NORTH}.
   * @param status               Asked, offered, refused or no answer.
   * @param askedAt              When it was asked.
   * @param answeredAt           When it answered, or nothing.
   * @param shareAmount          The share in EUR it offers, or nothing.
   * @param fundingMarginPercent The margin it asks, or nothing.
   * @param validUntil           Until when the offer holds, or nothing.
   * @param refusalReason        Why it refused, or nothing.
   * @param chosen               True for the partner bank whose offer the loan takes.
   */
  public record PartnerAnswerRow(
      String partnerBankId,
      PartnerAnswerStatus status,
      OffsetDateTime askedAt,
      OffsetDateTime answeredAt,
      BigDecimal shareAmount,
      BigDecimal fundingMarginPercent,
      LocalDate validUntil,
      String refusalReason,
      boolean chosen) {
  }

}
