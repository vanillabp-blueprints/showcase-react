package com.acme.bank.loanapproval;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.acme.bank.loanapproval.creditcheck.Asker;
import com.acme.bank.loanapproval.overdraft.OverdraftTaskHandler;

/**
 * Tells the case page of a credit check which case it may link to. The credit check knows the kind
 * and the number of the case which asked. The page links to that case only when the user sees such
 * cases in the cockpit, and the cockpit knows the case.
 */
@Component
public class AskingCaseLinks {

  /** The groups whose members see a portfolio review in the cockpit, as its module says. */
  private static final List<String> GROUPS_WHO_SEE_A_PORTFOLIO_REVIEW = List.of(Groups.RISK_MANAGERS, Groups.RISK_TEAM);

  @Autowired
  private Cockpit cockpit;

  /**
   * The id the cockpit gave the case which asked, if the user may see it.
   *
   * @param askedBy          The kind of case which asked.
   * @param askingCaseNumber The number of the case which asked.
   * @param userGroups       The groups of the user who looks at the credit check.
   * @return The id of the case in the cockpit, or empty if there is no link to show.
   */
  public Optional<String> workflowIdOf(
      final Asker askedBy,
      final String askingCaseNumber,
      final Set<String> userGroups) {

    final var seenBy = switch (askedBy) {
      case LOAN_REQUEST -> WorkflowTaskHandler.GROUPS_WHO_SEE_A_LOAN_REQUEST;
      case OVERDRAFT_REQUEST -> OverdraftTaskHandler.GROUPS_WHO_SEE_AN_OVERDRAFT_REQUEST;
      case PORTFOLIO_REVIEW -> GROUPS_WHO_SEE_A_PORTFOLIO_REVIEW;
    };
    if (seenBy
        .stream()
        .noneMatch(userGroups::contains)) {
      return Optional.empty();
    }
    return cockpit.workflowIdOf(askingCaseNumber);

  }

}
