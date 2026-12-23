package com.acme.bank.testdriver.loanapproval.config;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

import lombok.Data;

/**
 * The keys below {@code process-driver}.
 */
@ConfigurationProperties(prefix = "process-driver")
@Data
public class ProcessDriverProperties {

  /** The driver does nothing unless this is true. */
  private boolean enabled = false;

  /** How long a step waits for the API to show its result. */
  private Duration timeout = Duration.ofMinutes(1);

  /**
   * The address of the simulated cockpit, where the driver logs in the people it plays: the advisor
   * is the user of the dev shell, but the back office, the risk team and the approvers are not. Not
   * set, the driver has nobody to log in and plays the user of the dev shell in every step.
   */
  private String loginUrl;

  /**
   * The address of the simulator of the systems around the application. The driver asks it to let
   * treasury publish the interest rates, which the demo points after the rates need.
   */
  private String simulatorUrl;

}
