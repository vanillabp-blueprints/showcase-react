// Every web component of the module with its component, for the dev shell only. No visual entry
// imports this map: each entry defines its own components, so the cockpit loads a part only when
// it needs it. The map is a second list of the same names.
import { AssessRiskActions, AssessRiskForm, AssessRiskInformation } from '../components/assess-risk.jsx';
import { NewLoanButton } from '../components/header-button.jsx';
import { LoanPage } from '../components/loan-page.jsx';
import { SecondOpinion } from '../components/second-opinion.jsx';
import { names, PROCESS, secondOpinionDialog, TASK } from '../element-names.js';

export const componentsByName = {
  [names.userTask(PROCESS, TASK, 'form')]: AssessRiskForm,
  [names.userTask(PROCESS, TASK, 'information')]: AssessRiskInformation,
  [names.userTask(PROCESS, TASK, 'actions')]: AssessRiskActions,
  [names.workflow(PROCESS, 'page')]: LoanPage,
  [names.custom('new-loan')]: NewLoanButton,
  [secondOpinionDialog.element]: SecondOpinion,
};
