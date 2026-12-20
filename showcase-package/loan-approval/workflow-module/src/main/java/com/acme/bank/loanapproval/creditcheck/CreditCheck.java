package com.acme.bank.loanapproval.creditcheck;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import org.hibernate.annotations.DynamicUpdate;

import com.acme.bank.loanapproval.model.usertask.Task;

import io.vanillabp.spi.service.NoSyncWithBPMS;
import io.vanillabp.spi.service.SyncWithBPMS;
import org.hibernate.envers.Audited;
import org.hibernate.envers.NotAudited;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.MapKey;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;

/**
 * The workflow aggregate of a credit check: a case of its own with its own number. It knows who
 * asked, for which case and for which customer, and nothing else about the asking case. The
 * data of the customer is a copy of what the asking case handed over.
 *
 * <p>
 * The entity is {@code @DynamicUpdate}: the callback of the agency and the task of the process
 * write the same row at about the same time, each its own columns. No attribute reaches the
 * BPMS unless it says so ({@code @NoSyncWithBPMS}).
 * </p>
 *
 * @see <a href=
 *      "https://github.com/vanillabp/adapter-platform-integration/wiki/Workflow-aggregates">Workflow
 *      aggregates</a>
 */
@Audited
@Entity(name = "CreditCheck")
@Table(name = "CREDIT_CHECK")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@DynamicUpdate
@NoSyncWithBPMS
public class CreditCheck {

  /** The number of the credit check, the natural id of the case. */
  @Id
  private String creditCheckNumber;

  @Enumerated(EnumType.STRING)
  private CreditCheckStatus status;

  @Enumerated(EnumType.STRING)
  private Asker askedBy;

  /** The number of the case which asked: a loan request, an overdraft request or a portfolio review. */
  private String askingCaseNumber;

  /** The part of the asking case this credit check is for, for example a loan account. Empty if the case asks once. */
  private String askingCaseItem;

  /** The user who caused the request, or the system. The cockpit does not notify this user about it. */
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

  /** The reference the agency gave the inquiry. Empty until the agency was asked. */
  private String agencyReference;

  /** When the bank asked the agency. The agency has the time of the property to answer. */
  private OffsetDateTime agencyAskedAt;

  /** When the agency has to answer at the latest. The timer "2 days" of the model fires then. */
  private OffsetDateTime agencyDeadlineAt;

  /** The score from 0 to 1000, higher is better. Empty until a score is known. */
  private Integer score;

  /** Where the score comes from. Empty until a score is known. */
  @Enumerated(EnumType.STRING)
  private ScoreSource scoreSource;

  /** The source a risk analyst named for a score entered by hand, for example "second agency, report of 19 Nov". */
  private String manualSource;

  /** The risk analyst who entered the score by hand. Empty if the agency gave it. */
  private String ratedBy;

  /** When the agency made its report. */
  private OffsetDateTime reportedAt;

  /** When the score was given to the case which asked. It is given once. */
  private OffsetDateTime resultReportedAt;

  private OffsetDateTime finishedAt;

  /**
   * The user tasks of this credit check, each a row of its own. Loaded lazily, when somebody reads
   * it, so read it inside a transaction of the service. It is left out of {@code equals} and
   * {@code hashCode}, which would load it.
   */
  @NotAudited
  @OneToMany(cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
  @MapKey(name = "taskId")
  @JoinTable(
      name = "CREDIT_CHECK_TASKS",
      joinColumns = @JoinColumn(name = "CREDIT_CHECK_NUMBER"),
      inverseJoinColumns = @JoinColumn(name = "TASK_ID"))
  @Builder.Default
  @EqualsAndHashCode.Exclude
  @ToString.Exclude
  private Map<String, Task> tasks = new HashMap<>();

  /**
   * The user task with an id.
   *
   * @param taskId The id the BPMS gave the task.
   * @return The task, or nothing if this credit check has no task of that id.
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
   * When the agency has to answer at the latest, as the timer "2 days" reads it: counted from the
   * stored moment, in the form every BPMS fires at the same moment.
   *
   * @return The moment, or nothing as long as the agency was not asked.
   */
  @SyncWithBPMS
  public String getAgencyDeadline() {

    return (agencyDeadlineAt == null)
        ? null
        : DateTimeFormatter.ISO_OFFSET_DATE_TIME.format(agencyDeadlineAt.truncatedTo(ChronoUnit.SECONDS));

  }

  /**
   * The full name of the customer, as titles show it.
   *
   * @return First and last name.
   */
  public String customerName() {

    return customerFirstName + " " + customerLastName;

  }

}
