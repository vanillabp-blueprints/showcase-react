package com.acme.bank.loanmaintenance;

/**
 * The groups of requirement section 3 which this module checks or reports. The groups come from
 * the identity provider of the cockpit, and the cockpit passes them on.
 */
public final class Groups {

  /** The risk managers start portfolio reviews and look at them. */
  public static final String RISK_MANAGERS = "RISK_MANAGERS";

  /** The risk team assesses the loans at risk of a portfolio review. */
  public static final String RISK_TEAM = "RISK_TEAM";

  private Groups() {
  }

}
