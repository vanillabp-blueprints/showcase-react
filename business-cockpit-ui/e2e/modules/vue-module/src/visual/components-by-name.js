// Every web component of the module with its component, for the dev shell only. No visual entry
// imports this map: each entry defines its own components, so the cockpit loads a part only when
// it needs it. The map is a second list of the same names.
import { CheckLicenceForm } from '../components/check-licence.js';
import { NewRentalButton } from '../components/header-button.js';
import { RentalActions, RentalBody, RentalInformation, RentalPageAll } from '../components/rental-page.js';
import { SecondOpinion } from '../components/second-opinion.js';
import { names, PROCESS, secondOpinionDialog, TASK } from '../element-names.js';

export const componentsByName = {
  [names.userTask(PROCESS, TASK, 'page')]: CheckLicenceForm,
  [names.workflow(PROCESS, 'body')]: RentalBody,
  [names.workflow(PROCESS, 'information')]: RentalInformation,
  [names.workflow(PROCESS, 'actions')]: RentalActions,
  [names.workflow(PROCESS, 'page')]: RentalPageAll,
  [names.custom('new-rental')]: NewRentalButton,
  [secondOpinionDialog.element]: SecondOpinion,
};
