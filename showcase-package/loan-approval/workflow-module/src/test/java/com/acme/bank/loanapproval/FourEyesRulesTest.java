package com.acme.bank.loanapproval;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.acme.bank.loanapproval.model.Aggregate;

@DisplayName("Four eyes: who may approve a loan")
class FourEyesRulesTest {

  @Test
  @DisplayName("AC-22 neither the analyst nor the requester may approve, anybody else may")
  void neitherTheAnalystNorTheRequesterMayApprove() {

    assertThat(FourEyesRules.mayApprove("carol", "carol", "alice")).isFalse();
    assertThat(FourEyesRules.mayApprove("alice", "carol", "alice")).isFalse();
    assertThat(FourEyesRules.mayApprove("dave", "carol", "alice")).isTrue();

  }

  @Test
  @DisplayName("AC-22 a user who is both the analyst and the requester is excluded once; an unknown analyst excludes nobody else")
  void theExcludedUsersAreListedOnce() {

    assertThat(FourEyesRules.excluded("carol", "alice")).containsExactlyInAnyOrder("carol", "alice");
    assertThat(FourEyesRules.excluded("carol", "carol")).containsExactly("carol");
    assertThat(FourEyesRules.excluded(null, "alice")).containsExactly("alice");
    assertThat(FourEyesRules.excluded(null, null)).isEmpty();

  }

  @Test
  @DisplayName("4 a decision whose value is missing is not an approval: the loan request takes the path which commits to nothing")
  void aMissingDecisionIsNoApproval() {

    final var loanRequest = new Aggregate();

    assertThat(loanRequest.isApproved()).isFalse();
    loanRequest.takeApproval(true);
    assertThat(loanRequest.isApproved()).isTrue();
    assertThat(loanRequest.getRejectionReason()).isEqualTo("CREDIT_SCORE_TOO_LOW");
    loanRequest.takeApproval(false);
    assertThat(loanRequest.isApproved()).isFalse();
    assertThat(loanRequest.getRejectionReason()).isEqualTo("NOT_APPROVED");

  }

}
