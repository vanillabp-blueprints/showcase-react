package com.acme.bank.loanapproval.overdraft;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

import org.hibernate.annotations.DynamicUpdate;

import io.vanillabp.spi.service.NoSyncWithBPMS;
import io.vanillabp.spi.service.SyncWithBPMS;
import org.hibernate.envers.Audited;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * The workflow aggregate of an overdraft request: the case from the request of an advisor to the
 * limit being set or rejected. The data of the customer is a copy of what core banking said when
 * the advisor requested.
 *
 * <p>
 * The entity is {@code @DynamicUpdate}, and no attribute reaches the BPMS unless it says so
 * ({@code @NoSyncWithBPMS}). The decision table reads the score, and the gateway "Limit granted?"
 * reads whether a limit is granted.
 * </p>
 *
 * @see <a href=
 *      "https://github.com/vanillabp/adapter-platform-integration/wiki/Workflow-aggregates">Workflow
 *      aggregates</a>
 */
@Audited
@Entity(name = "OverdraftRequest")
@Table(name = "OVERDRAFT_REQUEST")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@DynamicUpdate
@NoSyncWithBPMS
public class OverdraftRequest {

  /** The number of the overdraft request, {@code OD-<year>-<6 digits>}, the natural id of the case. */
  @Id
  private String overdraftRequestNumber;

  @Enumerated(EnumType.STRING)
  private OverdraftStatus status;

  /** The advisor who pressed the button. */
  private String requestedBy;

  /** The user who caused the last change, or the system. The cockpit does not notify this user about it. */
  private String lastActionBy;

  private OffsetDateTime requestedAt;

  private String customerNumber;

  private String customerFirstName;

  private String customerLastName;

  private LocalDate customerDateOfBirth;

  private String customerStreet;

  private String customerPostalCode;

  private String customerCity;

  private String customerCountry;

  /** The phone number of the customer, only to find the case by it. */
  private String customerPhone;

  private String customerPreferredLanguage;

  /** The advisor of the customer, as core banking says. */
  private String advisor;

  /** The IBAN of the current account the limit is for. */
  private String currentAccount;

  /** The limit in EUR the customer asked for. */
  private BigDecimal requestedLimit;

  /** The number of the credit check this request asked for. Empty until it asked. */
  private String creditCheckNumber;

  /** The score from 0 to 1000 the credit check reported. Empty until it reported. */
  private Integer creditScore;

  private OffsetDateTime creditScoreReceivedAt;

  /** The share of the requested limit, in percent, which the decision table decided. */
  private Integer sharePercent;

  /** The limit in EUR which is granted. Empty as long as nothing is decided, and for a rejected request. */
  private BigDecimal grantedLimit;

  private OffsetDateTime finishedAt;

  /**
   * The credit score the decision table reads. An overdraft request without a score counts as the
   * score 0, which the table gives no share: a value which is missing leads to the path which
   * commits to nothing.
   *
   * @return The score from 0 to 1000.
   */
  @SyncWithBPMS
  public int getScore() {

    return (creditScore == null) ? 0 : creditScore;

  }

  /**
   * What the gateway "Limit granted?" asks. A request for which nothing was decided counts as not
   * granted, because a value which is missing leads to the path which spends no money.
   *
   * @return True if a limit is granted.
   */
  @SyncWithBPMS
  public boolean isLimitGranted() {

    return (grantedLimit != null) && OverdraftLimitRules.isGranted(grantedLimit);

  }

  /**
   * The full name of the customer, as titles show it.
   *
   * @return First and last name.
   */
  public String customerName() {

    return customerFirstName + " " + customerLastName;

  }

  /**
   * Whether the case is still going on.
   *
   * @return False once the limit is set or the request is rejected.
   */
  public boolean isOpen() {

    return (status == null) || !status.isEnd();

  }

}
