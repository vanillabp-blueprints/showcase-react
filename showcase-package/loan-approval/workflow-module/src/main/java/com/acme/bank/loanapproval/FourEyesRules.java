package com.acme.bank.loanapproval;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * Four eyes: the person who assessed the risk of a loan must not approve it, and neither may the
 * person who requested it. The rule knows no loan request and no user directory, only two names.
 */
final class FourEyesRules {

  private FourEyesRules() {
  }

  /**
   * Whether a user may decide about a loan.
   *
   * @param user      The user who wants to decide.
   * @param analyst   The user who assessed the risk of the loan, or nobody.
   * @param requester The user who requested the loan, or nobody.
   * @return False for the analyst and for the requester.
   */
  static boolean mayApprove(
      final String user,
      final String analyst,
      final String requester) {

    return !Objects.equals(user, analyst) && !Objects.equals(user, requester);

  }

  /**
   * The users the cockpit must not offer the task to.
   *
   * @param analyst   The user who assessed the risk of the loan, or nobody.
   * @param requester The user who requested the loan, or nobody.
   * @return Each of them once, without the empty ones.
   */
  static List<String> excluded(
      final String analyst,
      final String requester) {

    final var excluded = new ArrayList<String>();
    if (analyst != null) {
      excluded.add(analyst);
    }
    if ((requester != null) && !requester.equals(analyst)) {
      excluded.add(requester);
    }
    return excluded;

  }

}
