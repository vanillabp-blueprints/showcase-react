package com.acme.bank.loanapproval;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.acme.bank.loanapproval.api.server.LoanApprovalApi;
import com.acme.bank.loanapproval.api.server.model.ApprovalResult;
import com.acme.bank.loanapproval.api.server.model.ApproveLoanForm;
import com.acme.bank.loanapproval.api.server.model.ApproveLoanInput;
import com.acme.bank.loanapproval.api.server.model.AssessRiskForm;
import com.acme.bank.loanapproval.api.server.model.AssessRiskInput;
import com.acme.bank.loanapproval.api.server.model.CallAgain;
import com.acme.bank.loanapproval.api.server.model.CaseDocument;
import com.acme.bank.loanapproval.api.server.model.ChangeAdvisorInput;
import com.acme.bank.loanapproval.api.server.model.RegisterDocumentsInput;
import com.acme.bank.loanapproval.api.server.model.CallCustomerForm;
import com.acme.bank.loanapproval.api.server.model.CallCustomerInput;
import com.acme.bank.loanapproval.api.server.model.CreditCheckCase;
import com.acme.bank.loanapproval.api.server.model.CreditCheckReference;
import com.acme.bank.loanapproval.api.server.model.RateManuallyForm;
import com.acme.bank.loanapproval.api.server.model.RateManuallyInput;
import com.acme.bank.loanapproval.api.server.model.CheckContractForm;
import com.acme.bank.loanapproval.api.server.model.CheckContractInput;
import com.acme.bank.loanapproval.api.server.model.CheckDocumentForm;
import com.acme.bank.loanapproval.api.server.model.CheckDocumentInput;
import com.acme.bank.loanapproval.api.server.model.DocumentDecision;
import com.acme.bank.loanapproval.api.server.model.OpenDocumentTask;
import com.acme.bank.loanapproval.api.server.model.RejectionReason;
import com.acme.bank.loanapproval.api.server.model.CustomerName;
import com.acme.bank.loanapproval.api.server.model.LoanRequest;
import com.acme.bank.loanapproval.api.server.model.LoanRequestCase;
import com.acme.bank.loanapproval.api.server.model.LocalizedText;
import com.acme.bank.loanapproval.api.server.model.CaseAction;
import com.acme.bank.loanapproval.api.server.model.ModuleStatus;
import com.acme.bank.loanapproval.api.server.model.OpenTask;
import com.acme.bank.loanapproval.api.server.model.OverdraftRequestCase;
import com.acme.bank.loanapproval.api.server.model.PartnerAnswerRow;
import com.acme.bank.loanapproval.api.server.model.PartnerAnswerStatus;
import com.acme.bank.loanapproval.api.server.model.ProcessDefinition;
import com.acme.bank.loanapproval.api.server.model.ProcessElement;
import com.acme.bank.loanapproval.api.server.model.ProcessHistory;
import com.acme.bank.loanapproval.api.server.model.RiskAssessmentResult;
import com.acme.bank.loanapproval.api.server.model.OverdraftRequestInput;
import com.acme.bank.loanapproval.api.server.model.RequestedOverdraft;
import com.acme.bank.loanapproval.api.server.model.Problem;
import com.acme.bank.loanapproval.api.server.model.Refusal;
import com.acme.bank.loanapproval.api.server.model.RequestedLoan;
import com.acme.bank.loanapproval.api.server.model.WithdrawInput;
import com.acme.bank.loanapproval.creditcheck.CreditCheckService;
import com.acme.bank.loanapproval.creditcheck.RateManuallyEntry;
import com.acme.bank.loanapproval.creditcheck.UnknownCreditCheckException;
import com.acme.bank.loanapproval.overdraft.OverdraftForm;
import com.acme.bank.loanapproval.overdraft.OverdraftTaskHandler;
import com.acme.bank.loanapproval.overdraft.OverdraftService;
import com.acme.bank.loanapproval.overdraft.UnknownOverdraftRequestException;
import com.acme.bank.loanapproval.model.CheckDecision;
import com.acme.bank.loanapproval.model.DocumentHandedIn;
import com.acme.bank.loanapproval.model.DocumentType;

import java.util.List;

import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;

import io.vanillabp.spi.process.WorkflowElementHistory;

import io.vanillabp.cockpit.support.usertask.BcUserTaskExceptionHandler;

/**
 * Driving adapter: the API of the module for people in a browser, its forms and the process
 * driver. It implements the interface generated from {@code loan-approval.yaml}.
 *
 * <p>
 * The paths start with {@code /loan-approval}, the path of the module. The cockpit serves the
 * module below {@code /wm/loan-approval} and forwards what a form asks for to this path.
 * </p>
 *
 * <p>
 * Who may call is decided here, with the user the cockpit says is logged in ({@link Cockpit}):
 * only advisors request a loan and work on "Call customer". Everybody else gets 403. The
 * button in the header is for advisors only as well, but that decides what a user sees. This
 * check decides what a user may do, because anybody can call an endpoint with a tool.
 * </p>
 *
 * <p>
 * A task which is unknown, belongs to another loan request or is done is answered with 404 by
 * the handler of the cockpit's support library.
 * </p>
 */
@RestController
@Import(BcUserTaskExceptionHandler.class)
public class ApiController implements LoanApprovalApi {

  @Autowired
  private Service loanApproval;

  @Autowired
  private OverdraftService overdrafts;

  @Autowired
  private ContractService contracts;

  @Autowired
  private RiskAssessmentService riskAssessments;

  @Autowired
  private ApprovalService approvals;

  @Autowired
  private CaseService cases;

  @Autowired
  private CaseProcessService caseProcess;

  @Autowired
  private CreditCheckService creditChecks;

  @Autowired
  private AskingCaseLinks askingCaseLinks;

  @Autowired
  private Cockpit cockpit;

  @Autowired
  private TaskReaders readers;

  @Autowired
  private CaseChangesService caseChanges;

  @Override
  public ModuleStatus status() {

    return new ModuleStatus(loanApproval.moduleId());

  }

  @Override
  public CustomerName customerOf(
      final String customerNumber) {

    cockpit.requireMemberOf(Groups.ADVISORS);
    return loanApproval
        .customer(customerNumber)
        .map(customer -> new CustomerName(customer.customerNumber(), customer.name(), customer.currentAccounts()))
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "There is no customer with this number."));

  }

  @Override
  @ResponseStatus(HttpStatus.CREATED)
  public RequestedLoan requestLoan(
      final LoanRequest loanRequest) {

    // The advisor is the user the cockpit says is logged in. What the form says is not trusted.
    final var advisor = cockpit.requireMemberOf(Groups.ADVISORS);
    final var form = new LoanRequestForm(
        advisor.id(),
        loanRequest.customerNumber(),
        loanRequest.amount(),
        loanRequest.termMonths(),
        loanRequest.purpose(),
        loanRequest
            .documents()
            .stream()
            .map(ApiController::documentOf)
            .toList());

    return new RequestedLoan(loanApproval.request(form));

  }

  @Override
  @ResponseStatus(HttpStatus.CREATED)
  public RequestedOverdraft requestOverdraft(
      final OverdraftRequestInput overdraftRequest) {

    // The advisor is the user the cockpit says is logged in. What the form says is not trusted.
    final var advisor = cockpit.requireMemberOf(Groups.ADVISORS);
    final var form = new OverdraftForm(
        advisor.id(),
        overdraftRequest.customerNumber(),
        overdraftRequest.currentAccount(),
        overdraftRequest.requestedLimit());

    return new RequestedOverdraft(overdrafts.request(form));

  }

  @Override
  public CreditCheckReference getCreditCheckOfLoanRequest(
      final String loanRequestNumber) {

    cockpit.requireMemberOfOneOf(WorkflowTaskHandler.GROUPS_WHO_SEE_A_LOAN_REQUEST);
    return new CreditCheckReference(cases.creditCheckNumberOf(loanRequestNumber));

  }

  @Override
  public LoanRequestCase getLoanRequestCase(
      final String loanRequestNumber) {

    final var user = cockpit.requireMemberOfOneOf(WorkflowTaskHandler.GROUPS_WHO_SEE_A_LOAN_REQUEST);
    final var view = cases.caseOf(loanRequestNumber, user.groups());
    return new LoanRequestCase(
        view.loanRequestNumber(),
        view.customerName(),
        view.customerNumber(),
        view.customerPhone(),
        view.advisor(),
        view.amount(),
        view.termMonths(),
        view.purpose(),
        new LocalizedText(view.status().english(), view.status().german()),
        view.promisedAnswerDate(),
        view.creditScore(),
        view.riskClass() == null ? null : new LocalizedText(view.riskClass().english(), view.riskClass().german()),
        view
            .documents()
            .stream()
            .map(ApiController::caseDocumentOf)
            .toList(),
        view.interestRatePercent(),
        view.monthlyInstalment(),
        view.signedOn(),
        view.withdrawalPeriodEndsAt(),
        view.loanAccountNumber(),
        view.paidOutAt(),
        view.riskAssessment() == null
            ? null
            : new RiskAssessmentResult(
                view.riskAssessment().assessedBy(),
                view.riskAssessment().assessedAt(),
                com.acme.bank.loanapproval.api.server.model.Recommendation.valueOf(view.riskAssessment().recommendation().name()),
                view.riskAssessment().collateral(),
                view.riskAssessment().comment()),
        view.approval() == null
            ? null
            : new ApprovalResult(
                view.approval().decidedBy(),
                view.approval().decidedAt(),
                com.acme.bank.loanapproval.api.server.model.ApprovalDecision.valueOf(view.approval().decision().name()),
                view.approval().reason()),
        view
            .partnerAnswers()
            .stream()
            .map(answer -> new PartnerAnswerRow(
                answer.partnerBankId(),
                PartnerAnswerStatus.valueOf(answer.status().name()),
                answer.askedAt(),
                answer.answeredAt(),
                answer.shareAmount(),
                answer.fundingMarginPercent(),
                answer.validUntil(),
                answer.refusalReason(),
                answer.chosen()))
            .toList(),
        view
            .allowedActions()
            .stream()
            .map(action -> CaseAction.valueOf(action.name()))
            .toList());

  }

  @Override
  public List<ProcessDefinition> getProcessDefinitions(
      final String loanRequestNumber,
      final String historyContext) {

    cockpit.requireMemberOfOneOf(WorkflowTaskHandler.GROUPS_WHO_SEE_A_LOAN_REQUEST);
    return caseProcess
        .definitions(loanRequestNumber, historyContext)
        .stream()
        .map(definition -> new ProcessDefinition(
            definition.id(),
            definition.bpmnProcessId(),
            definition.version(),
            definition.usedByElements() == null ? List.of() : definition.usedByElements()))
        .toList();

  }

  @Override
  public Resource getProcessDiagram(
      final String loanRequestNumber,
      final String processDefinitionId) {

    cockpit.requireMemberOfOneOf(WorkflowTaskHandler.GROUPS_WHO_SEE_A_LOAN_REQUEST);
    return new InputStreamResource(caseProcess.diagram(loanRequestNumber, processDefinitionId));

  }

  @Override
  public List<com.acme.bank.loanapproval.api.server.model.Change> getLoanRequestChanges(
      final String loanRequestNumber) {

    cockpit.requireMemberOfOneOf(WorkflowTaskHandler.GROUPS_WHO_SEE_A_LOAN_REQUEST);
    return caseChanges
        .of(loanRequestNumber)
        .stream()
        .map(change -> new com.acme.bank.loanapproval.api.server.model.Change(
            change.revision(),
            change.at(),
            change.by(),
            change.bySystem(),
            change
                .fields()
                .stream()
                .map(field -> new com.acme.bank.loanapproval.api.server.model.FieldChange(
                    field.field(),
                    changed(field.from()),
                    changed(field.to())))
                .toList()))
        .toList();

  }

  private static com.acme.bank.loanapproval.api.server.model.ChangedValue changed(
      final com.acme.bank.audit.Value value) {

    return (value == null)
        ? null
        : new com.acme.bank.loanapproval.api.server.model.ChangedValue(value.en(), value.de());

  }

  @Override
  public ProcessHistory getProcessHistory(
      final String loanRequestNumber,
      final String historyContext) {

    cockpit.requireMemberOfOneOf(WorkflowTaskHandler.GROUPS_WHO_SEE_A_LOAN_REQUEST);
    final var history = caseProcess.history(loanRequestNumber, historyContext);
    final var elements = (history.elementsHistory() == null) ? List.<WorkflowElementHistory>of() : history.elementsHistory();
    return new ProcessHistory(
        history.processDefinitionId(),
        history.startTime(),
        history.endTime(),
        elements
            .stream()
            .map(element -> new ProcessElement(
                element.elementId(),
                element.elementType() == null ? null : element.elementType().name(),
                element.startTime(),
                element.endTime(),
                element.isCanceled(),
                element.error(),
                element.secondaryWorkflowHistoryContext()))
            .toList());

  }

  @Override
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void changeAdvisor(
      final String loanRequestNumber,
      final ChangeAdvisorInput input) {

    final var teamLead = cockpit.requireMemberOf(Groups.TEAM_LEADS);
    cases.changeAdvisor(loanRequestNumber, input.advisor(), teamLead.id());

  }

  @Override
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void withdrawLoanRequest(
      final String loanRequestNumber,
      final WithdrawInput input) {

    final var user = cockpit.requireMemberOfOneOf(List.of(Groups.ADVISORS, Groups.TEAM_LEADS));
    cases.withdraw(loanRequestNumber, input.reason(), user.id());

  }

  @Override
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void registerMissingDocuments(
      final String loanRequestNumber,
      final RegisterDocumentsInput input) {

    final var user = cockpit.requireMemberOfOneOf(List.of(Groups.ADVISORS, Groups.BACK_OFFICE));
    final var rows = (input.documents() == null) ? List.<com.acme.bank.loanapproval.api.server.model.DocumentHandedIn>of()
        : input.documents();
    cases.registerMissingDocuments(loanRequestNumber, rows
        .stream()
        .map(ApiController::documentOf)
        .toList(), user.id());

  }

  @Override
  public OpenTask openCallCustomer(
      final String loanRequestNumber) {

    cockpit.requireMemberOf(Groups.ADVISORS);
    return new OpenTask(loanApproval.openCallCustomerTask(loanRequestNumber));

  }

  @Override
  public CallCustomerForm getCallCustomerForm(
      final String loanRequestNumber,
      final String taskId) {

    final var reader = cockpit.requireMemberOrWorker(Groups.ADVISORS,
        user -> readers.workedOnLoanRequestTask(loanRequestNumber, taskId, user));
    final var form = loanApproval.callCustomerForm(loanRequestNumber, taskId, reader.groups().contains(Groups.ADVISORS));
    return new CallCustomerForm(
        form.loanRequestNumber(),
        form.customerName(),
        form.customerPhone(),
        form.customerPreferredLanguage(),
        form.amount(),
        form.termMonths(),
        form.purpose(),
        form.promisedAnswerDate(),
        form.attempts(),
        form.creditCheckConsent(),
        form.followUpDate(),
        form.readOnly());

  }

  @Override
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void saveCallCustomerDraft(
      final String loanRequestNumber,
      final String taskId,
      final CallCustomerInput input) {

    final var advisor = cockpit.requireMemberOf(Groups.ADVISORS);
    loanApproval.saveCallCustomerDraft(loanRequestNumber, taskId, input.creditCheckConsent(), advisor.id());

  }

  @Override
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void completeCallCustomer(
      final String loanRequestNumber,
      final String taskId,
      final CallCustomerInput input) {

    final var advisor = cockpit.requireMemberOf(Groups.ADVISORS);
    loanApproval.completeCallCustomer(loanRequestNumber, taskId, input.creditCheckConsent(), advisor.id());

  }

  @Override
  public CallAgain customerNotReached(
      final String loanRequestNumber,
      final String taskId) {

    final var advisor = cockpit.requireMemberOf(Groups.ADVISORS);
    final var again = loanApproval.customerNotReached(loanRequestNumber, taskId, advisor.id());
    return new CallAgain(again.attempts(), again.followUpDate());

  }

  @Override
  public List<OpenDocumentTask> openCheckDocuments(
      final String loanRequestNumber) {

    // Everybody who sees the loan request in the cockpit may see which of its documents wait for a
    // check. The form of a task is for the back office only.
    cockpit.requireMemberOfOneOf(WorkflowTaskHandler.GROUPS_WHO_SEE_A_LOAN_REQUEST);
    return loanApproval
        .openCheckDocuments(loanRequestNumber)
        .stream()
        .map(open -> new OpenDocumentTask(
            open.taskId(),
            com.acme.bank.loanapproval.api.server.model.DocumentType.valueOf(open
                .documentType()
                .name()),
            open.archiveReference()))
        .toList();

  }

  @Override
  public CheckDocumentForm getCheckDocumentForm(
      final String loanRequestNumber,
      final String taskId) {

    final var reader = cockpit.requireMemberOrWorker(Groups.BACK_OFFICE,
        user -> readers.workedOnLoanRequestTask(loanRequestNumber, taskId, user));
    final var form = loanApproval.checkDocumentForm(loanRequestNumber, taskId, reader.groups().contains(Groups.BACK_OFFICE));
    return new CheckDocumentForm(
        form.loanRequestNumber(),
        form.customerName(),
        com.acme.bank.loanapproval.api.server.model.DocumentType.valueOf(form
            .documentType()
            .name()),
        form.archiveReference(),
        form.amount(),
        form.decision() == null ? null : DocumentDecision.valueOf(form
            .decision()
            .name()),
        form.reason() == null ? null : RejectionReason.valueOf(form
            .reason()
            .name()),
        form.note(),
        form.readOnly());

  }

  @Override
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void saveCheckDocumentDraft(
      final String loanRequestNumber,
      final String taskId,
      final CheckDocumentInput input) {

    final var clerk = cockpit.requireMemberOf(Groups.BACK_OFFICE);
    loanApproval.saveCheckDocumentDraft(loanRequestNumber, taskId, entryOf(input), clerk.id());

  }

  @Override
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void completeCheckDocument(
      final String loanRequestNumber,
      final String taskId,
      final CheckDocumentInput input) {

    final var clerk = cockpit.requireMemberOf(Groups.BACK_OFFICE);
    loanApproval.completeCheckDocument(loanRequestNumber, taskId, entryOf(input), clerk.id());

  }

  @Override
  public OpenTask openCheckContract(
      final String loanRequestNumber) {

    cockpit.requireMemberOf(Groups.BACK_OFFICE);
    return new OpenTask(contracts.openCheckContractTask(loanRequestNumber));

  }

  @Override
  public CheckContractForm getCheckContractForm(
      final String loanRequestNumber,
      final String taskId) {

    final var reader = cockpit.requireMemberOrWorker(Groups.BACK_OFFICE,
        user -> readers.workedOnLoanRequestTask(loanRequestNumber, taskId, user));
    final var form = contracts.checkContractForm(loanRequestNumber, taskId, reader.groups().contains(Groups.BACK_OFFICE));
    return new CheckContractForm(
        form.loanRequestNumber(),
        form.customerName(),
        form.amount(),
        form.termMonths(),
        form.interestRatePercent(),
        form.monthlyInstalment(),
        form.partnerBankId(),
        form.signingDate(),
        form.signatureMatches(),
        form.allPagesSigned(),
        form.readOnly());

  }

  @Override
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void saveCheckContractDraft(
      final String loanRequestNumber,
      final String taskId,
      final CheckContractInput input) {

    final var clerk = cockpit.requireMemberOf(Groups.BACK_OFFICE);
    contracts.saveCheckContractDraft(loanRequestNumber, taskId, entryOf(input), clerk.id());

  }

  @Override
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void completeCheckContract(
      final String loanRequestNumber,
      final String taskId,
      final CheckContractInput input) {

    final var clerk = cockpit.requireMemberOf(Groups.BACK_OFFICE);
    contracts.completeCheckContract(loanRequestNumber, taskId, entryOf(input), clerk.id());

  }

  @Override
  public OpenTask openAssessRisk(
      final String loanRequestNumber) {

    cockpit.requireMemberOf(Groups.RISK_TEAM);
    return new OpenTask(riskAssessments.openAssessRiskTask(loanRequestNumber));

  }

  @Override
  public AssessRiskForm getAssessRiskForm(
      final String loanRequestNumber,
      final String taskId) {

    final var reader = cockpit.requireMemberOrWorker(Groups.RISK_TEAM,
        user -> readers.workedOnLoanRequestTask(loanRequestNumber, taskId, user));
    final var form = riskAssessments.assessRiskForm(loanRequestNumber, taskId, reader.groups().contains(Groups.RISK_TEAM));
    return new AssessRiskForm(
        form.loanRequestNumber(),
        form.customerName(),
        form.amount(),
        form.termMonths(),
        form.purpose(),
        form.score(),
        com.acme.bank.loanapproval.api.server.model.RiskClass.valueOf(form
            .riskClass()
            .name()),
        form
            .documents()
            .stream()
            .map(ApiController::caseDocumentOf)
            .toList(),
        form.recommendation() == null ? null : com.acme.bank.loanapproval.api.server.model.Recommendation.valueOf(form
            .recommendation()
            .name()),
        form.collateral(),
        form.comment(),
        form.readOnly());

  }

  @Override
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void saveAssessRiskDraft(
      final String loanRequestNumber,
      final String taskId,
      final AssessRiskInput input) {

    final var analyst = cockpit.requireMemberOf(Groups.RISK_TEAM);
    riskAssessments.saveAssessRiskDraft(loanRequestNumber, taskId, entryOf(input), analyst.id());

  }

  @Override
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void completeAssessRisk(
      final String loanRequestNumber,
      final String taskId,
      final AssessRiskInput input) {

    final var analyst = cockpit.requireMemberOf(Groups.RISK_TEAM);
    riskAssessments.completeAssessRisk(loanRequestNumber, taskId, entryOf(input), analyst.id());

  }

  @Override
  public OpenTask openApproveLoan(
      final String loanRequestNumber) {

    cockpit.requireMemberOf(Groups.APPROVERS);
    return new OpenTask(approvals.openApproveLoanTask(loanRequestNumber));

  }

  @Override
  public ApproveLoanForm getApproveLoanForm(
      final String loanRequestNumber,
      final String taskId) {

    final var reader = cockpit.requireMemberOrWorker(Groups.APPROVERS,
        user -> readers.workedOnLoanRequestTask(loanRequestNumber, taskId, user));
    final var form = approvals.approveLoanForm(loanRequestNumber, taskId, reader.id(),
        reader.groups().contains(Groups.APPROVERS));
    return new ApproveLoanForm(
        form.loanRequestNumber(),
        form.customerName(),
        form.amount(),
        form.termMonths(),
        form.purpose(),
        form.score(),
        com.acme.bank.loanapproval.api.server.model.RiskClass.valueOf(form
            .riskClass()
            .name()),
        form
            .documents()
            .stream()
            .map(ApiController::caseDocumentOf)
            .toList(),
        form.recommendation() == null ? null : com.acme.bank.loanapproval.api.server.model.Recommendation.valueOf(form
            .recommendation()
            .name()),
        form.collateral(),
        form.comment(),
        form.assessedBy(),
        form.readOnly(),
        form.decision() == null ? null : com.acme.bank.loanapproval.api.server.model.ApprovalDecision.valueOf(form
            .decision()
            .name()),
        form.reason());

  }

  @Override
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void saveApproveLoanDraft(
      final String loanRequestNumber,
      final String taskId,
      final ApproveLoanInput input) {

    final var user = cockpit.requireMemberOf(Groups.APPROVERS);
    approvals.saveApproveLoanDraft(loanRequestNumber, taskId, entryOf(input), user.id());

  }

  @Override
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void completeApproveLoan(
      final String loanRequestNumber,
      final String taskId,
      final ApproveLoanInput input) {

    final var approver = cockpit.requireMemberOf(Groups.APPROVERS);
    approvals.completeApproveLoan(loanRequestNumber, taskId, entryOf(input), approver.id());

  }

  @Override
  public OverdraftRequestCase getOverdraftRequestCase(
      final String overdraftRequestNumber) {

    cockpit.requireMemberOfOneOf(OverdraftTaskHandler.GROUPS_WHO_SEE_AN_OVERDRAFT_REQUEST);
    final var view = overdrafts.caseOf(overdraftRequestNumber);
    return new OverdraftRequestCase(
        view.overdraftRequestNumber(),
        view.customerName(),
        view.customerNumber(),
        view.currentAccount(),
        view.requestedLimit(),
        view.creditScore(),
        view.grantedLimit(),
        new LocalizedText(view.status().english(), view.status().german()));

  }

  @ExceptionHandler(UnknownOverdraftRequestException.class)
  @ResponseStatus(HttpStatus.NOT_FOUND)
  public void unknownOverdraftRequest(
      final UnknownOverdraftRequestException unknown) {
    // The status says it all.
  }

  @Override
  public CreditCheckCase getCreditCheckCase(
      final String creditCheckNumber) {

    final var user = cockpit.requireMemberOfOneOf(List.of(Groups.RISK_TEAM, Groups.RISK_MANAGERS));
    final var view = creditChecks.caseOf(creditCheckNumber);
    return new CreditCheckCase(
        view.creditCheckNumber(),
        view.customerName(),
        view.customerNumber(),
        com.acme.bank.loanapproval.api.server.model.Asker.valueOf(view
            .askedBy()
            .name()),
        view.askingCaseNumber(),
        askingCaseLinks
            .workflowIdOf(view.askedBy(), view.askingCaseNumber(), user.groups())
            .orElse(null),
        new LocalizedText(view.status().english(), view.status().german()),
        view.agencyReference(),
        view.score(),
        view.scoreSource() == null
            ? null
            : com.acme.bank.loanapproval.api.server.model.ScoreSource.valueOf(view
                .scoreSource()
                .name()),
        view.ratedBy());

  }

  @Override
  public OpenTask openRateManually(
      final String creditCheckNumber) {

    cockpit.requireMemberOf(Groups.RISK_TEAM);
    return new OpenTask(creditChecks.openRateManuallyTask(creditCheckNumber));

  }

  @Override
  public RateManuallyForm getRateManuallyForm(
      final String creditCheckNumber,
      final String taskId) {

    final var reader = cockpit.requireMemberOrWorker(Groups.RISK_TEAM,
        user -> readers.workedOnCreditCheckTask(creditCheckNumber, taskId, user));
    final var form = creditChecks.rateManuallyForm(creditCheckNumber, taskId, reader.groups().contains(Groups.RISK_TEAM));
    return new RateManuallyForm(
        form.creditCheckNumber(),
        form.customerName(),
        com.acme.bank.loanapproval.api.server.model.Asker.valueOf(form
            .askedBy()
            .name()),
        form.askingCaseNumber(),
        form.agencyAskedAt(),
        form.score(),
        form.source(),
        form.readOnly());

  }

  @Override
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void saveRateManuallyDraft(
      final String creditCheckNumber,
      final String taskId,
      final RateManuallyInput input) {

    final var analyst = cockpit.requireMemberOf(Groups.RISK_TEAM);
    creditChecks.saveRateManuallyDraft(creditCheckNumber, taskId, new RateManuallyEntry(input.score(), input.source()),
        analyst.id());

  }

  @Override
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void completeRateManually(
      final String creditCheckNumber,
      final String taskId,
      final RateManuallyInput input) {

    final var analyst = cockpit.requireMemberOf(Groups.RISK_TEAM);
    creditChecks.completeRateManually(creditCheckNumber, taskId, new RateManuallyEntry(input.score(), input.source()),
        analyst.id());

  }

  private static ApproveLoanEntry entryOf(
      final ApproveLoanInput input) {

    return new ApproveLoanEntry(
        input.decision() == null ? null : com.acme.bank.loanapproval.model.ApprovalDecision.valueOf(input
            .decision()
            .name()),
        input.reason());

  }

  private static AssessRiskEntry entryOf(
      final AssessRiskInput input) {

    return new AssessRiskEntry(
        input.recommendation() == null ? null : com.acme.bank.loanapproval.model.Recommendation.valueOf(input
            .recommendation()
            .name()),
        input.collateral(),
        input.comment());

  }

  private static CheckContractEntry entryOf(
      final CheckContractInput input) {

    return new CheckContractEntry(
        Boolean.TRUE.equals(input.signatureMatches()),
        Boolean.TRUE.equals(input.allPagesSigned()));

  }

  private static CheckDocumentEntry entryOf(
      final CheckDocumentInput input) {

    return new CheckDocumentEntry(
        input.decision() == null ? null : CheckDecision.valueOf(input
            .decision()
            .name()),
        input.reason() == null ? null : com.acme.bank.loanapproval.model.RejectionReason.valueOf(input
            .reason()
            .name()),
        input.note());

  }

  private static CaseDocument caseDocumentOf(
      final DocumentHandedIn document) {

    return new CaseDocument(
        com.acme.bank.loanapproval.api.server.model.DocumentType.valueOf(document
            .documentType()
            .name()),
        document.archiveReference(),
        document.decision() == null ? null : DocumentDecision.valueOf(document
            .decision()
            .name()),
        document.reason() == null ? null : RejectionReason.valueOf(document
            .reason()
            .name()),
        document.note());

  }

  private static DocumentHandedIn documentOf(
      final com.acme.bank.loanapproval.api.server.model.DocumentHandedIn document) {

    return new DocumentHandedIn(
        document.documentType() == null
            ? null
            : DocumentType.valueOf(document.documentType().name()),
        document.archiveReference());

  }

  /**
   * A wrong value is answered with 400 and the list of the wrong fields. The handler belongs to
   * this controller only, so the other module of the application keeps its own way of answering.
   *
   * @param refused What was wrong.
   * @return The wrong fields.
   */
  @ExceptionHandler(LoanRequestRefusedException.class)
  @ResponseStatus(HttpStatus.BAD_REQUEST)
  public Refusal refused(
      final LoanRequestRefusedException refused) {

    return new Refusal(refused
        .getProblems()
        .stream()
        .map(problem -> new Problem(problem.field(), problem.code()))
        .toList());

  }

  /**
   * A user who assessed the risk of the loan or requested it, and wants to decide about it, is
   * answered with 403.
   *
   * @param violation What the user tried.
   */
  @ExceptionHandler(FourEyesViolationException.class)
  @ResponseStatus(HttpStatus.FORBIDDEN)
  public void fourEyes(
      final FourEyesViolationException violation) {
    // The status says it all.
  }

  /**
   * A loan request which does not exist is answered with 404.
   *
   * @param unknown The number nobody knows.
   */
  @ExceptionHandler(UnknownLoanRequestException.class)
  @ResponseStatus(HttpStatus.NOT_FOUND)
  public void unknown(
      final UnknownLoanRequestException unknown) {
    // The status says it all.
  }

  /**
   * A credit check which does not exist is answered with 404.
   *
   * @param unknown The number nobody knows.
   */
  @ExceptionHandler(UnknownCreditCheckException.class)
  @ResponseStatus(HttpStatus.NOT_FOUND)
  public void unknownCreditCheck(
      final UnknownCreditCheckException unknown) {
    // The status says it all.
  }

  /**
   * Documents for a loan request which does not wait for them are answered with 409, so the page says why and
   * loads the case again.
   *
   * @param notWaiting The loan request which does not wait for documents.
   */
  @ExceptionHandler(LoanRequestNotWaitingForDocumentsException.class)
  @ResponseStatus(HttpStatus.CONFLICT)
  public void notWaitingForDocuments(
      final LoanRequestNotWaitingForDocumentsException notWaiting) {
    // The status says it all.
  }

  /**
   * An action on a case which has ended is answered with 409, so the page says why and loads the case again.
   *
   * @param ended The loan request which has ended.
   */
  @ExceptionHandler(LoanRequestEndedException.class)
  @ResponseStatus(HttpStatus.CONFLICT)
  public void ended(
      final LoanRequestEndedException ended) {
    // The status says it all.
  }

}
