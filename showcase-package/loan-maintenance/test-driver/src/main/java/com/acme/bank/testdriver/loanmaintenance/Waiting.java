package com.acme.bank.testdriver.loanmaintenance;

import java.time.Duration;
import java.util.function.Predicate;
import java.util.function.Supplier;

import org.awaitility.core.ConditionTimeoutException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;

import com.acme.bank.testdriver.loanmaintenance.config.ProcessDriverProperties;

import static org.awaitility.Awaitility.await;

/**
 * Waits until the API of the module shows what a step expects. The BPMS opens a task a moment
 * after the step before it, so a step asks until the task is there.
 */
@Component
public class Waiting {

  @Autowired
  private ProcessDriverProperties properties;

  /**
   * Asks again and again until the answer is what the step waits for. A 404 counts as "not yet".
   *
   * @param scenario The scenario, which names the state the driver tries to reach.
   * @param what     What the step waits for, in the message if it does not come.
   * @param look     The question to the API of the module. It runs as the user the step plays.
   * @param done     Whether the answer is what the step waits for.
   * @param <T>      The type of the answer.
   * @return The answer which satisfied the step.
   * @throws ProcessStateNotReachedException If the answer does not come within the timeout of the driver.
   */
  <T> T until(
      final Scenario scenario,
      final String what,
      final Supplier<T> look,
      final Predicate<T> done) {

    try {
      return await()
          .atMost(properties.getTimeout())
          .pollInterval(Duration.ofMillis(200))
          // The cookie of the user the driver plays belongs to this thread, see ActingAs.
          .pollInSameThread()
          .ignoreExceptionsMatching(HttpClientErrorException.NotFound.class::isInstance)
          .until(look::get, done);
    } catch (ConditionTimeoutException e) {
      throw new ProcessStateNotReachedException(
          scenario.getState(),
          "The review " + scenario.getCaseId() + " has not got " + what + " after " + properties.getTimeout());
    }

  }

}
