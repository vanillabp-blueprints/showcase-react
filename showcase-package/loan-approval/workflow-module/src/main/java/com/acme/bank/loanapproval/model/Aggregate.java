package com.acme.bank.loanapproval.model;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.hibernate.annotations.DynamicUpdate;

import com.acme.bank.loanapproval.model.usertask.AssessRiskTaskData;
import com.acme.bank.loanapproval.model.usertask.CheckDocumentTaskData;
import com.acme.bank.loanapproval.model.usertask.Task;

import io.vanillabp.spi.service.NoSyncWithBPMS;
import io.vanillabp.spi.service.SyncWithBPMS;
import org.hibernate.envers.Audited;
import org.hibernate.envers.NotAudited;
import jakarta.persistence.CascadeType;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.MapKey;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;

/**
 * The workflow aggregate of a loan request: one entity per workflow instance, holding everything
 * the process needs to know. There are no process variables.
 *
 * <p>
 * The entity has a name of its own, because one persistence unit cannot hold the aggregates of
 * two workflow modules both called {@code Aggregate}. It is {@code @DynamicUpdate}, so a
 * transaction writes only the columns it changed. No attribute reaches the BPMS unless it says
 * so ({@code @NoSyncWithBPMS}).
 * </p>
 *
 * <p>
 * The data of the customer is a copy of what core banking said when the loan request was taken.
 * A change of the customer file later does not change a running loan request.
 * </p>
 *
 * @see <a href=
 *      "https://github.com/vanillabp/adapter-platform-integration/wiki/Workflow-aggregates">Workflow
 *      aggregates</a>
 */
@Audited
@Entity(name = "LoanApproval")
@Table(name = "LOAN_APPROVAL")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@DynamicUpdate
@NoSyncWithBPMS
public class Aggregate {

  /** From this amount on the bank keeps only half of the loan and needs a partner bank for the other half. */
  private static final BigDecimal PARTNER_SHARE_FROM = new BigDecimal("100000.00");

  /** From this amount on a loan is very large, and the head of lending has to know. */
  private static final BigDecimal VERY_LARGE_FROM = new BigDecimal("100000.00");

  /** The recipient of the first copy of the contract: the customer of the loan request. */
  public static final String COPY_TO_CUSTOMER = "CUSTOMER";

  /** The recipient of the second copy of the contract: the partner bank of the loan request. */
  public static final String COPY_TO_PARTNER_BANK = "PARTNER_BANK";

  /** The number of the loan request, the natural id of the case. */
  @Id
  private String loanRequestNumber;

  @Enumerated(EnumType.STRING)
  private LoanRequestStatus status;

  private String requestedBy;

  private OffsetDateTime requestedAt;

  /**
   * The user who caused the latest change. The cockpit does not notify this user about what the
   * change opens: nobody needs a notification about the task their own click made.
   */
  private String lastActionBy;

  /** The day by which the bank has promised the customer an answer. */
  private LocalDate promisedAnswerDate;

  /** The user name of the advisor of the customer in core banking. This is the advisor of the case. */
  private String advisor;

  private String customerNumber;

  private String customerFirstName;

  private String customerLastName;

  private LocalDate customerDateOfBirth;

  private String customerStreet;

  private String customerPostalCode;

  private String customerCity;

  private String customerCountry;

  private String customerPhone;

  private String customerEmail;

  private String customerPreferredLanguage;

  /** The current account the loan is paid out to. */
  private String customerCurrentAccount;

  private BigDecimal amount;

  private int termMonths;

  private String purpose;

  @Builder.Default
  @ElementCollection(fetch = FetchType.EAGER)
  @CollectionTable(name = "LOAN_APPROVAL_DOCUMENT", joinColumns = @JoinColumn(name = "LOAN_REQUEST_NUMBER"))
  // The position names a row in the history of changes, which cannot tell two equal rows apart.
  @OrderColumn(name = "POSITION")
  private List<DocumentHandedIn> documents = new ArrayList<>();

  /**
   * The result of the latest document check: true if every document of the round is accepted and
   * every required document type has an accepted document. Empty until a check is complete. The
   * one transaction which completes the last check of a round writes it.
   */
  private Boolean documentsComplete;

  /**
   * How many rounds of the document check are complete. The letter which asks for missing documents
   * carries the number, so a round which is told twice sends one letter.
   */
  private int documentCheckRounds;

  /**
   * Until when the customer can hand in the missing documents: the moment the letter was sent plus
   * the property {@code loan-approval.missing-documents-within}. The timer "14 days" reads it. Empty
   * until the bank asked for documents.
   */
  private OffsetDateTime documentsDeadlineAt;

  /**
   * Whether the customer agreed to the credit check on the phone. Empty until the advisor
   * completes "Call customer", which is the only thing which writes it: a draft never reaches
   * this attribute.
   */
  private Boolean creditCheckConsent;

  /**
   * The number of the credit check this loan request asked for. A case of its own, which reports
   * its score back. Empty until the loan request asked.
   */
  private String creditCheckNumber;

  /** The credit score from 0 to 1000, higher is better. Empty until the credit check reported it. */
  private Integer creditScore;

  /** When the loan request took the score. It takes it once. */
  private OffsetDateTime creditScoreReceivedAt;

  /**
   * What the decision table "Determine risk class" decided. Empty until the process has
   * decided. The decision table is the only one who decides: the aggregate only keeps the result.
   */
  @Enumerated(EnumType.STRING)
  private RiskClass riskClass;

  /**
   * Whether the decision table gave the class {@code LOW}: the loan request goes on without a risk
   * assessment. The model asks this and not for the class itself.
   *
   * @return {@code true} for a low risk, {@code false} while nothing is decided.
   */
  @SyncWithBPMS
  public boolean isLowRisk() {

    return riskClass == RiskClass.LOW;

  }

  /**
   * Whether the decision table gave the class {@code MEDIUM} or {@code HIGH}: the risk team has to
   * assess the loan request.
   *
   * @return {@code true} for a medium or high risk, {@code false} while nothing is decided.
   */
  @SyncWithBPMS
  public boolean isMediumOrHighRisk() {

    return (riskClass == RiskClass.MEDIUM) || (riskClass == RiskClass.HIGH);

  }

  /**
   * What the approver decided: true for approved, false for rejected. Empty until "Approve loan"
   * is completed, and a decision which is empty is no approval.
   */
  private Boolean approvalGranted;

  /** The publication of treasury whose rate priced the offer. Empty until the offer is prepared. */
  private String ratesPublicationId;

  /** The yearly rate in percent of the offer, taken from the publication. Empty until the offer is prepared. */
  private BigDecimal interestRatePercent;

  /** The monthly instalment of the offer, an annuity rounded half up to the cent. Empty until the offer is prepared. */
  private BigDecimal monthlyInstalment;

  /** The id the e-signature service gave the envelope of the contract. Empty until the contract is sent. */
  private String contractEnvelopeId;

  /**
   * Until when the customer can sign: the moment the contract was sent plus the property
   * {@code loan-approval.offer-valid-for}. The expiry of the envelope and the timer "14 days" both
   * take it from here. Empty until the contract is sent.
   */
  private OffsetDateTime offerExpiresAt;

  /**
   * When the customer signed, as the e-signature service says. Empty until then. The loan request
   * takes it once, and the withdrawal period counts from its date.
   */
  private OffsetDateTime contractSignedAt;

  /**
   * When the withdrawal period is over: the signing plus the property
   * {@code loan-approval.withdrawal-period}, or {@code large-loan-withdrawal-period} for a large
   * loan. The timer "Withdrawal period over" reads it. Empty until the loan waits for the period.
   */
  private OffsetDateTime withdrawalPeriodEndsAt;

  /**
   * The moment of the payout run the loan is waiting for: the first run of the cron after the
   * withdrawal period. The timer "Next payout run" reads it. Empty until the loan waits for the run.
   */
  private OffsetDateTime payoutRunAt;

  /** Why the customer withdrew the loan request, free text. Empty unless the loan request was withdrawn. */
  @Column(length = 1000)
  private String withdrawalReason;

  /** The user name of the advisor or team lead who withdrew the loan request. Empty unless it was withdrawn. */
  private String withdrawnBy;

  /** When the loan request was withdrawn. Empty unless it was withdrawn. */
  private OffsetDateTime withdrawnAt;

  /** The number of the loan account core banking opened. Empty until the loan is paid out. */
  private String loanAccountNumber;

  /** When core banking paid the loan out. Empty until then. */
  private OffsetDateTime paidOutAt;

  /**
   * The id of the partner bank whose offer was chosen, for example {@code PB-SOUTH}. Empty when no
   * partner bank takes a share, which is the case for every loan below 100,000.00 EUR.
   */
  private String partnerBankId;

  /**
   * The partner banks which were asked for a share, in the order of the configuration: the active
   * partner banks at the moment the loan request reached "Determine partner banks". The section "Get
   * partner offer" runs once per entry. Empty for a loan which needs no partner bank.
   */
  @Builder.Default
  @ElementCollection(fetch = FetchType.EAGER)
  @CollectionTable(name = "LOAN_APPROVAL_PARTNER_BANK", joinColumns = @JoinColumn(name = "LOAN_REQUEST_NUMBER"))
  @OrderColumn(name = "POSITION")
  @Column(name = "PARTNER_BANK_ID")
  private List<String> partnerBanksAsked = new ArrayList<>();

  /**
   * How long after it was asked a partner bank is reminded: the property {@code loan-approval.partner-reminder-after}
   * at the moment the loan request reached "Determine partner banks". The timer "2 days" of every run of
   * the section reads it, so a loan request keeps the value it started with. Empty before that.
   */
  private Duration partnerReminderPeriod;

  /**
   * How long after it was asked a partner bank may take to answer: the property {@code loan-approval.partner-answer-within}
   * at the moment the loan request reached "Determine partner banks". The timer "3 days" reads it. Empty
   * before that.
   */
  private Duration partnerDeadlinePeriod;

  /**
   * Whether a partner bank made a valid offer. Empty until "Choose best offer" has decided, and a
   * decision which is empty is no offer: the gateway "Offer found?" takes the path which commits to
   * nothing.
   */
  private Boolean partnerOfferFound;

  /**
   * What each partner bank did with the request, a row per partner bank, by the id of the partner
   * bank. Loaded lazily, so read it inside a transaction of the service. Every run of the section
   * "Get partner offer" adds its own row and the answers change only their own row. It is left out
   * of {@code equals} and {@code hashCode}, which would load it.
   */
  @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
  @MapKey(name = "partnerBankId")
  @JoinTable(
      name = "LOAN_APPROVAL_PARTNER_ANSWERS",
      joinColumns = @JoinColumn(name = "LOAN_REQUEST_NUMBER"),
      inverseJoinColumns = @JoinColumn(name = "REQUEST_REFERENCE"))
  @Builder.Default
  @EqualsAndHashCode.Exclude
  @ToString.Exclude
  private Map<String, PartnerBankAnswer> partnerAnswers = new HashMap<>();

  /**
   * The user tasks of this loan request, each a row of its own. Loaded lazily, when somebody
   * reads it: a service task or the start of the process never needs the tasks, and the list
   * grows with every task the process opens. So read it inside a transaction of the service. It
   * is left out of {@code equals} and {@code hashCode}, which would load it.
   */
  @NotAudited
  @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
  @MapKey(name = "taskId")
  @JoinTable(
      name = "LOAN_APPROVAL_TASKS",
      joinColumns = @JoinColumn(name = "LOAN_REQUEST_NUMBER"),
      inverseJoinColumns = @JoinColumn(name = "TASK_ID"))
  @Builder.Default
  @EqualsAndHashCode.Exclude
  @ToString.Exclude
  private Map<String, Task> tasks = new HashMap<>();

  /**
   * The full name of the customer, as titles and forms show it.
   *
   * @return First and last name.
   */
  public String customerName() {

    return customerFirstName + " " + customerLastName;

  }

  /**
   * Whether the case is still going on. A loan request ends when the loan is paid out, when the
   * customer did not hand in the missing documents, when the bank rejects it, when the customer
   * declines the contract, when the offer expires, or when the customer withdraws it.
   *
   * @return False once the loan is paid out, rejected, incomplete, declined, expired or withdrawn.
   */
  public boolean isOpen() {

    return (status != LoanRequestStatus.PAID_OUT)
        && (status != LoanRequestStatus.INCOMPLETE)
        && (status != LoanRequestStatus.REJECTED)
        && (status != LoanRequestStatus.CUSTOMER_DECLINED)
        && (status != LoanRequestStatus.OFFER_EXPIRED)
        && (status != LoanRequestStatus.WITHDRAWN);

  }

  /**
   * Why the letter of rejection is sent: what the task "Send rejection letter" brings along as its
   * parameter {@code reason}. No partner bank made a valid offer: {@code NO_PARTNER_BANK}. The
   * approver rejected the loan: {@code NOT_APPROVED}. Otherwise the
   * loan request is rejected on this path because the decision table gave the class {@code REJECT},
   * or gave nothing at all, so the score is too low.
   *
   * @return The name of the reason.
   */
  @SyncWithBPMS
  public String getRejectionReason() {

    if (Boolean.FALSE.equals(partnerOfferFound)) {
      return LoanRejectionReason.NO_PARTNER_BANK.name();
    }
    return Boolean.FALSE.equals(approvalGranted)
        ? LoanRejectionReason.NOT_APPROVED.name()
        : LoanRejectionReason.CREDIT_SCORE_TOO_LOW.name();

  }

  /**
   * What the gateway "Approved?" asks. A loan request whose approver has not decided counts as
   * not approved, because a value which is missing leads to the path which spends nothing and
   * commits to nothing.
   *
   * @return True if the approver approved the loan.
   */
  @SyncWithBPMS
  public boolean isApproved() {

    return Boolean.TRUE.equals(approvalGranted);

  }

  /**
   * Keeps what the approver decided.
   *
   * @param approved True if the approver approved the loan, false if the approver rejected it.
   */
  public void takeApproval(
      final boolean approved) {

    approvalGranted = approved;

  }

  /**
   * The user who completed the task "Assess risk" of this loan request: the person who must not
   * approve it. Reads the tasks, so call it inside a transaction.
   *
   * @return The task of the risk assessment, or nothing if nobody completed one.
   */
  public Optional<Task> completedAssessment() {

    return tasks
        .values()
        .stream()
        .filter(task -> task.holds(AssessRiskTaskData.class))
        .filter(task -> task.getCompletedBy() != null)
        .max(Comparator.comparing(Task::getCompletedAt));

  }

  /**
   * A user task of this loan request.
   *
   * @param taskId The id the BPMS gave the task.
   * @return The task, or nothing if this loan request has no task of that id.
   */
  public Optional<Task> getTask(
      final String taskId) {

    return Optional.ofNullable(tasks.get(taskId));

  }

  /**
   * Adds a user task the BPMS just opened.
   *
   * @param task The new task.
   */
  public void addTask(
      final Task task) {

    tasks.put(task.getTaskId(), task);

  }

  /**
   * The documents the next check has to look at: those nobody checked yet. The multi-instance
   * task "Check document" opens one task per entry. Only the archive references reach the BPMS,
   * because each task is handed one of them and the business code finds the rest here.
   *
   * @return The archive references of the documents without a decision.
   */
  @SyncWithBPMS
  public List<String> getDocumentsToCheck() {

    return documents
        .stream()
        .filter(DocumentHandedIn::isUnchecked)
        .map(DocumentHandedIn::archiveReference)
        .toList();

  }

  /**
   * What the gateway "All documents accepted?" asks. A result nobody computed does not count as an
   * acceptance: a value which is missing leads to the path which commits to nothing.
   *
   * @return True only after a check found the documents complete.
   */
  @SyncWithBPMS
  public boolean isDocumentsAccepted() {

    return Boolean.TRUE.equals(documentsComplete);

  }

  /**
   * When the customer has to hand in the missing documents, as the timer "14 days" reads it:
   * counted from the stored moment, in the form every BPMS fires at the same moment.
   *
   * @return The deadline, or nothing as long as the bank did not ask for documents.
   */
  @SyncWithBPMS
  public String getDocumentsDeadline() {

    return timerDate(documentsDeadlineAt);

  }

  /**
   * The credit score the decision table reads. A loan request without a score counts as the score
   * 0, which the table rejects: a value which is missing leads to the path which commits to nothing.
   *
   * @return The score from 0 to 1000.
   */
  @SyncWithBPMS
  public int getScore() {

    return (creditScore == null) ? 0 : creditScore;

  }

  /**
   * The amount in euro the decision table reads. A decision table compares numbers, and the
   * smallest step of the amounts in its ranges is one cent, which a double holds exactly enough
   * to tell 99,999.99 from 100,000.00.
   *
   * @return The amount, 0 if there is none.
   */
  @SyncWithBPMS
  public double getAmountInEuro() {

    return (amount == null) ? 0 : amount.doubleValue();

  }

  /**
   * When the offer expires, as the timer "14 days" reads it: an ISO-8601 date with offset and with
   * seconds, which every BPMS fires at the same moment. The timer reads the value of the last sync
   * point, so it is counted from the stored moment and never from now.
   *
   * @return The expiry, or nothing as long as the contract is not sent.
   */
  @SyncWithBPMS
  public String getOfferExpiry() {

    return timerDate(offerExpiresAt);

  }

  /**
   * When the withdrawal period is over, as the timer "Withdrawal period over" reads it: counted
   * from the stored moment, in the form every BPMS fires at the same moment.
   *
   * @return The end of the period, or nothing as long as the loan does not wait for it.
   */
  @SyncWithBPMS
  public String getWithdrawalPeriodEnd() {

    return timerDate(withdrawalPeriodEndsAt);

  }

  /**
   * The moment of the payout run, as the timer "Next payout run" reads it.
   *
   * @return The moment of the run, or nothing as long as the loan does not wait for it.
   */
  @SyncWithBPMS
  public String getPayoutRun() {

    return timerDate(payoutRunAt);

  }

  private static String timerDate(
      final OffsetDateTime moment) {

    return (moment == null)
        ? null
        : DateTimeFormatter.ISO_OFFSET_DATE_TIME.format(moment.truncatedTo(ChronoUnit.SECONDS));

  }

  /**
   * The day the customer signed, in the offset the e-signature service reported.
   *
   * @return The date, or nothing as long as the contract is not signed.
   */
  public LocalDate signingDate() {

    return (contractSignedAt == null)
        ? null
        : contractSignedAt.toLocalDate();

  }

  /**
   * Who gets a copy of the signed contract, in the order of the copies: the customer first, then
   * the partner bank if the loan has one. The multi-instance task "Send contract copy" runs once per
   * entry, one after the other. The entries say who, and the business code finds the address here.
   *
   * @return {@link #COPY_TO_CUSTOMER}, and {@link #COPY_TO_PARTNER_BANK} when a partner bank was chosen.
   */
  @SyncWithBPMS
  public List<String> getContractCopyRecipients() {

    return (partnerBankId == null)
        ? List.of(COPY_TO_CUSTOMER)
        : List.of(COPY_TO_CUSTOMER, COPY_TO_PARTNER_BANK);

  }

  /**
   * What the gateway "Partner share needed?" asks: a very large loan needs a partner bank. A loan
   * request without an amount counts as small, because a value which is missing leads to the path
   * which spends nothing and commits to nothing.
   *
   * @return True from 100,000.00 EUR on.
   */
  @SyncWithBPMS
  public boolean isPartnerShareNeeded() {

    return (amount != null) && (amount.compareTo(PARTNER_SHARE_FROM) >= 0);

  }

  /**
   * What the gateway "Very large loan?" asks. A loan request without an amount counts as not very
   * large, because a value which is missing leads to the path which spends nothing and commits to
   * nothing.
   *
   * @return True from 100,000.00 EUR on.
   */
  @SyncWithBPMS
  public boolean isVeryLargeLoan() {

    return (amount != null) && (amount.compareTo(VERY_LARGE_FROM) >= 0);

  }

  /**
   * The partner banks the multi-instance section "Get partner offer" runs for, one run each. Only
   * the ids reach the BPMS, because each run is handed one of them and the business code finds the
   * rest here.
   *
   * @return The ids of the partner banks which were asked, in the order they were chosen.
   */
  @SyncWithBPMS
  public List<String> getPartnerBankIds() {

    return List.copyOf(partnerBanksAsked);

  }

  /**
   * When a partner bank is reminded, as the timer "2 days" reads it: an ISO-8601 duration, counted from
   * the moment the run of the section starts waiting.
   *
   * @return The wait, or nothing as long as the partner banks were not determined.
   */
  @SyncWithBPMS
  public String getPartnerReminderAfter() {

    return durationOf(partnerReminderPeriod);

  }

  /**
   * When the answer of a partner bank is given up, as the timer "3 days" reads it: an ISO-8601
   * duration, counted from the moment the run of the section starts waiting.
   *
   * @return The wait, or nothing as long as the partner banks were not determined.
   */
  @SyncWithBPMS
  public String getPartnerDeadlineAfter() {

    return durationOf(partnerDeadlinePeriod);

  }

  private static String durationOf(
      final Duration period) {

    return (period == null)
        ? null
        : period.toString();

  }

  /**
   * What the gateway "Offer found?" asks. A loan request for which "Choose best offer" has not
   * decided counts as having no offer, because a value which is missing leads to the path which
   * spends nothing and commits to nothing.
   *
   * @return True if a partner bank made a valid offer and was chosen.
   */
  @SyncWithBPMS
  public boolean isOfferFound() {

    return Boolean.TRUE.equals(partnerOfferFound);

  }

  /**
   * The row of the answer of a partner bank.
   *
   * @param partnerBankId The partner bank, for example {@code PB-NORTH}.
   * @return The row, or nothing if the partner bank was not asked.
   */
  public Optional<PartnerBankAnswer> partnerAnswerOf(
      final String partnerBankId) {

    return Optional.ofNullable(partnerAnswers.get(partnerBankId));

  }

  /**
   * Keeps the request just sent to a partner bank.
   *
   * @param answer The row of the partner bank, waiting for its answer.
   */
  public void addPartnerAnswer(
      final PartnerBankAnswer answer) {

    partnerAnswers.put(answer.getPartnerBankId(), answer);

  }

  /**
   * Keeps the partner bank which "Choose best offer" took, or that no partner bank made a valid offer.
   *
   * @param chosen The partner bank which was chosen, or {@code null} if no partner bank made a valid offer.
   */
  public void takePartnerChoice(
      final String chosen) {

    partnerBankId = chosen;
    partnerOfferFound = chosen != null;

  }

  /**
   * Keeps the offer: the rate of the publication and the instalment which follows from it.
   *
   * @param publicationId The id of the publication the rate is from.
   * @param ratePercent   The yearly rate in percent.
   * @param instalment    The monthly instalment.
   */
  public void takeOffer(
      final String publicationId,
      final BigDecimal ratePercent,
      final BigDecimal instalment) {

    ratesPublicationId = publicationId;
    interestRatePercent = ratePercent;
    monthlyInstalment = instalment;

  }

  /**
   * The document types the loan needs and has no accepted document of.
   *
   * @return The missing types, in the order of the requirement.
   */
  public List<DocumentType> missingDocumentTypes() {

    return RequiredDocuments
        .forAmount(amount)
        .stream()
        .filter(type -> documents
            .stream()
            .noneMatch(document -> (document.documentType() == type) && document.isAccepted()))
        .toList();

  }

  /**
   * The documents a clerk rejected for a type the loan still has no accepted document of. These are
   * the ones the customer has to hand in again, with the reason.
   *
   * @return The rejected documents, in the order they were handed in.
   */
  public List<DocumentHandedIn> rejectedDocumentsToReplace() {

    final var missing = missingDocumentTypes();
    return documents
        .stream()
        .filter(document -> document.decision() == CheckDecision.REJECT)
        .filter(document -> missing.contains(document.documentType()))
        .toList();

  }

  /**
   * Adds documents the customer handed in after the request for missing documents. Nobody checked
   * them yet, so the next round of the check opens a task for each of them and for no other.
   * Documents which were accepted stay accepted.
   *
   * @param handedIn The new documents.
   */
  public void registerDocuments(
      final List<DocumentHandedIn> handedIn) {

    documents.addAll(handedIn);
    documentsComplete = null;

  }

  /**
   * Writes what the clerks decided into the documents and decides whether the documents are
   * complete. Called once per round, by the transaction which completes the last check. A
   * document which was accepted before keeps its decision, and a document without a result
   * counts as not accepted.
   *
   * @param results The completed form per archive reference.
   */
  public void takeCheckResults(
      final Map<String, CheckDocumentTaskData> results) {

    var everyCheckedDocumentIsAccepted = true;
    for (var index = 0; index < documents.size(); index++) {
      final var document = documents.get(index);
      if (!document.isUnchecked()) {
        continue;
      }
      final var result = results.get(document.archiveReference());
      if ((result == null) || (result.decision() == null)) {
        everyCheckedDocumentIsAccepted = false;
        continue;
      }
      documents.set(index, document.checkedAs(result.decision(), result.reason(), result.note()));
      everyCheckedDocumentIsAccepted &= result.decision() == CheckDecision.ACCEPT;
    }
    documentsComplete = everyCheckedDocumentIsAccepted && missingDocumentTypes().isEmpty();
    documentCheckRounds++;

  }

}
