package com.acme.bank.testdriver.loanmaintenance;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.stereotype.Component;

import lombok.extern.slf4j.Slf4j;

/**
 * Brings a case of the module to a named state through the API of the module, never through the
 * BPMS. A test calls {@link #advanceTo(ProcessState)} and starts there.
 */
@Slf4j
@Component
public class ProcessDriver {

  @Autowired
  private ApplicationContext steps;

  @Autowired
  private ActingAs actingAs;

  /**
   * Runs the step which finishes the state, as nobody who is logged in. That is enough for a
   * state which asks nothing of a user.
   *
   * @param state The state to reach.
   * @return What the driver learned on the way.
   * @throws ProcessStateNotReachedException If the case did not reach the state.
   */
  public Scenario advanceTo(
      final ProcessState state) {

    return advanceTo(state, null);

  }

  /**
   * Runs the step which finishes the state, as the user with this login.
   *
   * @param state                The state to reach.
   * @param cookieOfTheLoggedIn  The {@code Cookie} header of a user who is logged in at the
   *                             cockpit, or {@code null}. The module refuses a user who is no
   *                             advisor where the step needs one.
   * @return What the driver learned on the way.
   * @throws ProcessStateNotReachedException If the case did not reach the state.
   */
  public Scenario advanceTo(
      final ProcessState state,
      final String cookieOfTheLoggedIn) {

    final var scenario = new Scenario();
    // The state is the one the driver tries to reach, so a step which waits can say what it missed.
    scenario.setState(state);
    actingAs.use(cookieOfTheLoggedIn);
    try {
      steps.getBean(state.finishedBy()).run(scenario);
    } finally {
      actingAs.nobody();
    }
    scenario.setState(state);
    log.info("The case reached the state {}", state);
    return scenario;

  }

}
