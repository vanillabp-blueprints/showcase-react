package com.acme.bank.loanmaintenance.model;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

import org.hibernate.annotations.DynamicUpdate;

import io.vanillabp.spi.service.NoSyncWithBPMS;
import io.vanillabp.spi.service.SyncWithBPMS;
import org.hibernate.envers.Audited;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * The workflow aggregate of a portfolio review: one entity per workflow instance, holding everything
 * the process needs to know. There are no process variables.
 *
 * <p>
 * The entity has a name of its own, because one persistence unit cannot hold the aggregates of
 * two workflow modules both called {@code Aggregate}. It is {@code @DynamicUpdate}, so a
 * transaction writes only the columns it changed. No attribute reaches the BPMS unless it says
 * so ({@code @NoSyncWithBPMS}).
 * </p>
 *
 * @see <a href=
 *      "https://github.com/vanillabp/adapter-platform-integration/wiki/Workflow-aggregates">Workflow
 *      aggregates</a>
 */
@Audited
@Entity(name = "LoanMaintenance")
@Table(name = "LOAN_MAINTENANCE")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@DynamicUpdate
@NoSyncWithBPMS
public class Aggregate {

  /** The number of the review, for example {@code PR-2026-000007}, the natural id of the case. */
  @Id
  private String reviewNumber;

  /** How the review started. */
  @Enumerated(EnumType.STRING)
  private ReviewKind kind;

  @Enumerated(EnumType.STRING)
  private ReviewStatus status;

  /** The user who pressed the button, or {@code system} for a scheduled review. */
  private String requestedBy;

  /** Why the risk manager asked for the review. Empty for a scheduled review. */
  private String reason;

  private OffsetDateTime startedAt;

  /** When the review ended. Empty while it runs. */
  private OffsetDateTime finishedAt;

  /** How many loans the review took. */
  private int loansSelected;

  /**
   * The loan accounts the review took, in the order of the register. The section "Review loan" runs
   * once for each of them.
   */
  @Builder.Default
  @ElementCollection(fetch = FetchType.EAGER)
  @CollectionTable(name = "LOAN_MAINTENANCE_LOAN", joinColumns = @JoinColumn(name = "REVIEW_NUMBER"))
  @OrderColumn(name = "POSITION")
  @Column(name = "LOAN_ACCOUNT_NUMBER")
  private List<String> selectedLoans = new ArrayList<>();

  /**
   * The loan accounts whose new score makes them loans at risk. The decision "Loan at risk?" of a
   * run of the section asks whether its own loan is among them.
   */
  @Builder.Default
  @ElementCollection(fetch = FetchType.EAGER)
  @CollectionTable(name = "LOAN_MAINTENANCE_AT_RISK", joinColumns = @JoinColumn(name = "REVIEW_NUMBER"))
  @OrderColumn(name = "POSITION")
  @Column(name = "LOAN_ACCOUNT_NUMBER")
  private List<String> loansAtRisk = new ArrayList<>();

  /**
   * The loans the section "Review loan" runs for, one run each. Only the numbers reach the BPMS,
   * because each run is handed one of them and the business code finds the rest in the row of
   * the loan.
   *
   * @return The loan account numbers, in the order of the register.
   */
  @SyncWithBPMS
  public List<String> getLoanAccountNumbers() {

    return List.copyOf(selectedLoans);

  }

  /**
   * The loans the decision "Loan at risk?" sends to the task. A run of the section looks for its
   * own loan in this list, so no process variable holds a decision per loan.
   *
   * @return The loan account numbers of the loans at risk.
   */
  @SyncWithBPMS
  public List<String> getAtRiskLoanAccountNumbers() {

    return List.copyOf(loansAtRisk);

  }

  /**
   * Whether the selection holds a loan. The gateway "Any loans to review?" reads it, and the path
   * "no", which spends nothing, is the default flow.
   */
  @SyncWithBPMS
  public boolean isAnyLoans() {

    return loansSelected > 0;

  }

}
