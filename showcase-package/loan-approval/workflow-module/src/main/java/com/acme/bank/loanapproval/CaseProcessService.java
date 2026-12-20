package com.acme.bank.loanapproval;

import java.io.InputStream;
import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;

import com.acme.bank.loanapproval.model.AggregateRepository;

import io.vanillabp.spi.process.ProcessDefinition;
import io.vanillabp.spi.process.WorkflowHistory;

/**
 * What the process part of the case page asks: the models of the case, the diagram of one of them
 * and the history. The three calls only read what the process engine knows. They change nothing
 * and move no case on, so they run without a transaction of their own.
 */
@org.springframework.stereotype.Service
public class CaseProcessService {

  @Autowired
  private AggregateRepository loanRequests;

  @Autowired
  private Workflow workflow;

  /**
   * The models the case uses.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param historyContext    The context of a call activity, or {@code null} for the case itself.
   * @return The models, the one the case runs on first.
   * @throws UnknownLoanRequestException If there is no such loan request.
   */
  public List<ProcessDefinition> definitions(
      final String loanRequestNumber,
      final String historyContext) {

    return workflow.processDefinitions(loanRequestOf(loanRequestNumber), historyContext);

  }

  /**
   * The BPMN XML of a model of the case.
   *
   * @param loanRequestNumber   The number of the loan request.
   * @param processDefinitionId The id of the model, or {@code null} for the one the case runs on.
   * @return The BPMN XML.
   * @throws UnknownLoanRequestException If there is no such loan request.
   */
  public InputStream diagram(
      final String loanRequestNumber,
      final String processDefinitionId) {

    final var definitionId = (processDefinitionId != null)
        ? processDefinitionId
        : definitions(loanRequestNumber, null)
            .getFirst()
            .id();
    return workflow.bpmnXml(definitionId);

  }

  /**
   * What the case went through.
   *
   * @param loanRequestNumber The number of the loan request.
   * @param historyContext    The context of a call activity, or {@code null} for the case itself.
   * @return The history.
   * @throws UnknownLoanRequestException If there is no such loan request.
   */
  public WorkflowHistory history(
      final String loanRequestNumber,
      final String historyContext) {

    return workflow.history(loanRequestOf(loanRequestNumber), historyContext);

  }

  private com.acme.bank.loanapproval.model.Aggregate loanRequestOf(
      final String loanRequestNumber) {

    return loanRequests
        .findById(loanRequestNumber)
        .orElseThrow(() -> new UnknownLoanRequestException(loanRequestNumber));

  }

}
