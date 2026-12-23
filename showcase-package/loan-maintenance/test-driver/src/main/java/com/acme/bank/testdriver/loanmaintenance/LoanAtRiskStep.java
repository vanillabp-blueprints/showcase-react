package com.acme.bank.testdriver.loanmaintenance;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;

import com.acme.bank.loanmaintenance.api.client.LoanMaintenanceApi;
import com.acme.bank.loanmaintenance.api.client.model.StartPortfolioReviewInput;
import com.acme.bank.testdriver.loanmaintenance.loanapproval.client.ProcessDriverApi;

/**
 * A loan at risk: loan-approval brings a new loan request to the payout, which puts the loan into
 * the register. A risk manager starts a portfolio review. The simulated agency rates Jane Roe with
 * 480 for the portfolio monitoring, so her loan is at risk and the risk team has the task "Assess
 * loan at risk" open. The case of the scenario is the review.
 *
 * <p>
 * The payout waits for the withdrawal period and the payout run, so this demo point needs the
 * short durations of a demo (the tests of the modules set them). With the durations of the bank
 * it does not arrive within the timeout of the driver, and the driver says so.
 * </p>
 */
@Component
public class LoanAtRiskStep implements Step {

  private static final String RISK_MANAGER = "grace";

  private static final String RISK_TEAM = "bob";

  @Autowired
  private LoanMaintenanceApi loanMaintenance;

  @Autowired
  private ActingAs actingAs;

  @Autowired
  private Waiting waiting;

  /** Where the process driver of loan-approval is: the same application, unless the key names another. */
  @Value("${process-driver.loan-approval-url:${loan-maintenance-gui-api.client.base-url:}}")
  private String loanApprovalUrl;

  @Override
  public void run(
      final Scenario scenario) {

    bringALoanToThePayout(scenario);

    final var review = actingAs.asCaller(RISK_MANAGER, () -> loanMaintenance
        .startPortfolioReview(new StartPortfolioReviewInput("Demo of a loan at risk"))
        .reviewNumber());
    scenario.setCaseId(review);

    scenario.setUserTaskId(waiting.until(
        scenario,
        "the user task 'Assess loan at risk'",
        () -> actingAs.as(RISK_TEAM, () -> loanMaintenance.openAssessLoanAtRisk(review, null)),
        task -> task.taskId() != null).taskId());

  }

  private void bringALoanToThePayout(
      final Scenario scenario) {

    try {
      HttpServiceProxyFactory
          .builderFor(RestClientAdapter.create(RestClient.create(loanApprovalUrl)))
          .build()
          .createClient(ProcessDriverApi.class)
          .advanceTo("LOAN_PAID_OUT");
    } catch (HttpClientErrorException | org.springframework.web.client.HttpServerErrorException e) {
      throw new ProcessStateNotReachedException(
          ProcessState.LOAN_AT_RISK,
          "loan-approval did not pay out a loan: " + e.getResponseBodyAsString());
    }

  }

}
