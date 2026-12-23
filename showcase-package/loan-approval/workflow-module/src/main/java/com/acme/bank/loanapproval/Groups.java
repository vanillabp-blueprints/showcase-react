package com.acme.bank.loanapproval;

/**
 * The groups of requirement section 3 which this module checks or reports. The groups come from
 * the identity provider of the cockpit, and the cockpit passes them on.
 */
public final class Groups {

  /** Advisors request loans and overdrafts, call customers and register missing documents. */
  public static final String ADVISORS = "ADVISORS";

  /** Team leads hand a case to another advisor. */
  public static final String TEAM_LEADS = "TEAM_LEADS";

  /** The back office checks documents and signed contracts. */
  public static final String BACK_OFFICE = "BACK_OFFICE";

  /** The risk team rates customers and assesses the risk of loans. */
  public static final String RISK_TEAM = "RISK_TEAM";

  /** Approvers approve or reject loans. */
  public static final String APPROVERS = "APPROVERS";

  /** The risk managers look at credit checks and portfolio reviews. */
  public static final String RISK_MANAGERS = "RISK_MANAGERS";

  private Groups() {
  }

}
