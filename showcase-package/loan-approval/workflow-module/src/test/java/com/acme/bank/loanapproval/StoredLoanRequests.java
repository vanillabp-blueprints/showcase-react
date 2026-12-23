package com.acme.bank.loanapproval;

import java.util.List;
import java.util.Optional;

import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.acme.bank.loanapproval.model.Aggregate;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.PartnerBankAnswer;
import com.acme.bank.loanapproval.model.usertask.Task;
import com.acme.bank.loanapproval.model.usertask.TaskData;

/**
 * Reads a loan request with its user tasks for a test. The tasks are loaded lazily and the module
 * keeps no database session open, so a test reads them inside a transaction of its own.
 */
final class StoredLoanRequests {

  /** A user task as it is stored: what a test asserts on, readable after the transaction. */
  record StoredTask(
      String taskId,
      boolean open,
      boolean canceled,
      String completedBy,
      TaskData data) {
  }

  private final AggregateRepository loanRequests;

  private final TransactionTemplate transaction;

  StoredLoanRequests(
      final AggregateRepository loanRequests,
      final PlatformTransactionManager transactionManager) {

    this.loanRequests = loanRequests;
    this.transaction = new TransactionTemplate(transactionManager);

  }

  /**
   * The user tasks of a loan request.
   *
   * @param loanRequestNumber The number of the loan request.
   * @return Its tasks, in no order.
   */
  List<StoredTask> tasksOf(
      final String loanRequestNumber) {

    return transaction.execute(status -> loanRequests
        .findById(loanRequestNumber)
        .map(Aggregate::getTasks)
        .map(tasks -> tasks
            .values()
            .stream()
            .map(StoredLoanRequests::stored)
            .toList())
        .orElse(List.of()));

  }

  /**
   * The user task with an id.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param taskId            The id of the user task.
   * @return The task, or nothing.
   */
  Optional<StoredTask> taskOf(
      final String loanRequestNumber,
      final String taskId) {

    return tasksOf(loanRequestNumber)
        .stream()
        .filter(task -> task.taskId().equals(taskId))
        .findFirst();

  }

  /**
   * What the partner banks answered, a row per partner bank.
   *
   * @param loanRequestNumber The number of the loan request.
   * @return The rows, in no order. They are complete: nothing of them loads later.
   */
  List<PartnerBankAnswer> partnerAnswersOf(
      final String loanRequestNumber) {

    return transaction.execute(status -> loanRequests
        .findById(loanRequestNumber)
        .map(Aggregate::getPartnerAnswers)
        .map(answers -> List.copyOf(answers.values()))
        .orElse(List.of()));

  }

  private static StoredTask stored(
      final Task task) {

    return new StoredTask(task.getTaskId(), task.isOpen(), task.isCanceled(), task.getCompletedBy(), task.getData());

  }

}
