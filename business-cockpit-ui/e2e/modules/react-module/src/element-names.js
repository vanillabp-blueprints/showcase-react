import { createElementNames } from '@acme/bc-module-kit';
import { BUILD_ID, WORKFLOW_MODULE_ID } from './bc-build.js';

export const names = createElementNames(WORKFLOW_MODULE_ID, BUILD_ID);

export const PROCESS = 'LoanApproval';
export const TASK = 'assessRisk';

// The dialog of the module, with the visual entry that defines it.
export const secondOpinionDialog = { entry: 'SecondOpinionDialog', element: names.custom('second-opinion') };
