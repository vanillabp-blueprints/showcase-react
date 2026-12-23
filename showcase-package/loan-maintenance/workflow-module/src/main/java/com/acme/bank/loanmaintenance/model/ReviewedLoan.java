package com.acme.bank.loanmaintenance.model;

import java.time.OffsetDateTime;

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
 * One loan a portfolio review took: the row of the case page and the claim on the loan. While the
 * review runs, no other review takes the loan (requirement 9.3).
 *
 * <p>
 * The row is not part of the aggregate. The loans of a review run side by side, and every run
 * writes the row of its own loan and no other, so the runs do not overwrite each other.
 * </p>
 */
@Entity(name = "ReviewedLoan")
@Table(name = "REVIEWED_LOAN")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReviewedLoan {

  /** The review number and the loan account number, which together are the natural id. */
  @Id
  private String id;

  private String reviewNumber;

  private String loanAccountNumber;

  private String customerNumber;

  private String customerName;

  /** The last known score when the review took the loan. */
  private int oldScore;

  /** Whether the loan was on the watch list when the review took it. */
  private boolean onWatchListBefore;

  /** Whether the loan is on the watch list when the review is done with it. */
  private boolean onWatchListAfter;

  /** When the review asked for the credit check of this loan. Empty until it asked. */
  private OffsetDateTime creditCheckAskedAt;

  /** The score the credit check found. Empty until it answered. */
  private Integer newScore;

  /** Whether the new score makes the loan a loan at risk (requirement 9.3). Decided when the score comes. */
  private boolean atRisk;

  /** The id of the user task "Assess loan at risk" of this loan. Empty if the loan is not at risk. */
  private String taskId;

  /** Whether the risk team can still work on the task of this loan. */
  private boolean taskOpen;

  /** What the task of the loan holds while somebody works on it and did not complete it. */
  @Enumerated(EnumType.STRING)
  private LoanDecision draftDecision;

  private String draftComment;

  /**
   * The users who worked on the task of this loan: whoever saved a draft or completed it, separated
   * by commas. They may read the task for good, also after they left the group.
   */
  private String workedOnBy;

  /** What the risk analyst decided. Empty for a loan which is not at risk. */
  @Enumerated(EnumType.STRING)
  private LoanDecision decision;

  private String comment;

  /** The risk analyst who completed the task. */
  private String decidedBy;

  private OffsetDateTime decidedAt;

  /** When the result of the review was written into the register. Empty while the loan is being reviewed. */
  private OffsetDateTime reviewedAt;

  /**
   * The id of a row.
   *
   * @param reviewNumber      The number of the review.
   * @param loanAccountNumber The number of the loan account.
   * @return The id.
   */
  public static String idOf(
      final String reviewNumber,
      final String loanAccountNumber) {

    return reviewNumber + "/" + loanAccountNumber;

  }

  /**
   * Notes that a user worked on the task of this loan, so the user may read it later.
   *
   * @param user The user who saved a draft or completed the task.
   * @return True if the user was not noted before.
   */
  public boolean recordWork(
      final String user) {

    if ((user == null) || workedOnUsers().contains(user)) {
      return false;
    }
    workedOnBy = (workedOnBy == null) ? user : (workedOnBy + "," + user);
    return true;

  }

  /**
   * The users who worked on the task of this loan, in the order they began.
   *
   * @return The user names, none if nobody worked on it.
   */
  public java.util.List<String> workedOnUsers() {

    return (workedOnBy == null) || workedOnBy.isBlank()
        ? java.util.List.of()
        : java.util.List.of(workedOnBy.split(","));

  }

}
