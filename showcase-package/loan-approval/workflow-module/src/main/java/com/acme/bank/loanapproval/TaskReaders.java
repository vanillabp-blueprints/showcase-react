package com.acme.bank.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.acme.bank.loanapproval.creditcheck.CreditCheckRepository;
import com.acme.bank.loanapproval.model.AggregateRepository;
import com.acme.bank.loanapproval.model.usertask.Task;

/**
 * Who worked on a user task. Somebody who saved a draft or completed a task may read it for good,
 * also after leaving the group which may work on it. They can no longer change it.
 */
@Component
@Transactional(readOnly = true)
public class TaskReaders {

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private CreditCheckRepository creditChecks;

  /**
   * Whether a user worked on a user task of a loan request.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param taskId            The id of the user task.
   * @param user              The user name.
   * @return True if the user saved a draft or completed the task. False also if there is no such task.
   */
  public boolean workedOnLoanRequestTask(
      final String loanRequestNumber,
      final String taskId,
      final String user) {

    return loanRequests
        .findById(loanRequestNumber)
        .flatMap(loanRequest -> loanRequest.getTask(taskId))
        .map(task -> task.wasWorkedOnBy(user))
        .orElse(false);

  }

  /**
   * Whether a user worked on a user task of a credit check.
   *
   * @param creditCheckNumber The number of the credit check.
   * @param taskId            The id of the user task.
   * @param user              The user name.
   * @return True if the user saved a draft or completed the task. False also if there is no such task.
   */
  public boolean workedOnCreditCheckTask(
      final String creditCheckNumber,
      final String taskId,
      final String user) {

    return creditChecks
        .findById(creditCheckNumber)
        .flatMap(creditCheck -> creditCheck.getTask(taskId))
        .map(Task::workedOnUsers)
        .map(users -> users.contains(user))
        .orElse(false);

  }

}
