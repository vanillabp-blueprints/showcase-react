package com.acme.bank.testdriver.loanmaintenance;

import java.util.Optional;

import lombok.Getter;
import lombok.Setter;

/**
 * What the driver knows about the case it brings to a state.
 */
@Getter
@Setter
public class Scenario {

  private ProcessState state;

  private String caseId;

  private String userTaskId;

  /**
   * The id of the open user task, if a person has something to do.
   *
   * @return The id, or empty.
   */
  public Optional<String> openUserTaskId() {

    return Optional.ofNullable(userTaskId);

  }

}
