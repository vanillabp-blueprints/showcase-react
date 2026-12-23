package com.acme.bank.loanapproval.model.usertask;

import java.time.OffsetDateTime;
import java.util.List;

import jakarta.persistence.Basic;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.ToString;

/**
 * One user task of a loan request, from the moment the BPMS opens it until it is completed or
 * canceled. Every user task is a row of its own, so the same task definition may be open several
 * times at once, and every one of them keeps its own draft.
 *
 * <p>
 * The draft is in {@link #getData() data}, and only there. Saving a form changes this row and
 * nothing else. The loan request learns about the result when the task is completed, in the same
 * transaction which completes the task in the BPMS. Until then a branch of the process which runs
 * at the same time cannot see a half-finished answer and take it for the truth.
 * </p>
 *
 * <p>
 * The row stays after the task is done. It says who completed the task and when, or that the
 * process canceled it. A form opened later still finds what was entered.
 * </p>
 */
@Entity(name = "LoanApprovalTask")
@Table(name = "LOAN_APPROVAL_TASK")
@Getter
@ToString
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Task {

  private static final String SEPARATOR = ",";

  /** The id the BPMS gave the user task. */
  @Id
  private String taskId;

  /**
   * The draft while the task is open, and what the user sent once it is completed. Loaded lazily,
   * when somebody reads it: the bytecode enhancement of Hibernate, which the POM of the module
   * switches on, makes a single attribute lazy. Reading the tasks of a loan request, to find the
   * open ones, does not load the form of each of them.
   */
  @Basic(fetch = FetchType.LAZY)
  @Column(length = 4000)
  @Convert(converter = TaskDataConverter.class)
  @Getter(AccessLevel.NONE)
  private TaskData data;

  /** When the BPMS opened the task. */
  @Column
  private OffsetDateTime createdAt;

  /** When a draft was saved last, empty if never. */
  @Column
  private OffsetDateTime updatedAt;

  /** When the task was completed or canceled, empty while it is open. */
  @Column
  private OffsetDateTime completedAt;

  /** Who completed the task. Empty while it is open, and empty if the process canceled it. */
  @Column
  private String completedBy;

  /**
   * The users who worked on the task: whoever saved a draft or completed it, separated by commas.
   * They may read the task for good, also after they left the group which may work on it. The
   * cockpit hears about them as the admitted users of the task.
   */
  @Column(length = 1000)
  @Getter(AccessLevel.NONE)
  private String workedOnBy;

  /**
   * A user task the BPMS just opened.
   *
   * @param taskId The id the BPMS gave the task.
   * @param data   What the form holds at the start.
   * @return The new task.
   */
  public static Task opened(
      final String taskId,
      final TaskData data) {

    final var task = new Task();
    task.taskId = taskId;
    task.data = data;
    task.createdAt = OffsetDateTime.now();
    return task;

  }

  /**
   * The data of the form, already of the type the caller expects.
   *
   * @param <T> The record of this kind of user task.
   * @return The draft, or what was sent at the end.
   * @throws ClassCastException If the task holds data of another kind of user task.
   */
  @SuppressWarnings("unchecked")
  public <T extends TaskData> T getData() {

    return (T) data;

  }

  /**
   * Whether the task is one of a kind. It reads the data, so it loads it.
   *
   * @param type The record of a kind of user task.
   * @return Whether this task holds the data of that kind.
   */
  public boolean holds(
      final Class<? extends TaskData> type) {

    return type.isInstance(data);

  }

  /**
   * Whether somebody can still work on the task.
   *
   * @return True until the task is completed or canceled.
   */
  public boolean isOpen() {

    return completedAt == null;

  }

  /**
   * Whether the process took the task away before somebody completed it.
   *
   * @return True if the task ended without a user.
   */
  public boolean isCanceled() {

    return (completedAt != null) && (completedBy == null);

  }

  /**
   * Keeps what the form holds right now. It changes this task only, never the loan request.
   *
   * @param draft The values of the form.
   */
  public void saveDraft(
      final TaskData draft) {

    data = draft;
    updatedAt = OffsetDateTime.now();

  }

  /**
   * Marks the task as completed by a user, with the values sent at the end.
   *
   * @param result The values of the form.
   * @param user   Who completed the task.
   */
  public void complete(
      final TaskData result,
      final String user) {

    final var now = OffsetDateTime.now();
    data = result;
    updatedAt = now;
    completedAt = now;
    completedBy = user;
    recordWork(user);

  }

  /** Marks the task as canceled by the process. The draft stays. */
  public void cancel() {

    completedAt = OffsetDateTime.now();
    completedBy = null;

  }

  /**
   * Notes that a user worked on the task, so the user may read it later.
   *
   * @param user The user who saved a draft or completed the task.
   * @return True if the user was not noted before.
   */
  public boolean recordWork(
      final String user) {

    if ((user == null) || workedOnUsers().contains(user)) {
      return false;
    }
    workedOnBy = (workedOnBy == null) ? user : (workedOnBy + SEPARATOR + user);
    return true;

  }

  /**
   * The users who worked on the task, in the order they began.
   *
   * @return The user names, none if nobody worked on it.
   */
  public List<String> workedOnUsers() {

    return (workedOnBy == null) || workedOnBy.isBlank()
        ? List.of()
        : List.of(workedOnBy.split(SEPARATOR));

  }

  /**
   * Whether the user worked on the task and so may read it for good.
   *
   * @param user The user name.
   * @return True if the user saved a draft or completed the task.
   */
  public boolean wasWorkedOnBy(
      final String user) {

    return workedOnUsers().contains(user);

  }

}
