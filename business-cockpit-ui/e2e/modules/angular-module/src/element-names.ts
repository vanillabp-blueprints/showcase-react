import { createElementNames } from '@acme/bc-module-kit';
import { BUILD_ID, WORKFLOW_MODULE_ID } from './bc-build';

export const names = createElementNames(WORKFLOW_MODULE_ID, BUILD_ID);

export const PROCESS = 'TaxiRide';
export const TASK = 'confirmRide';

// The dialog of the module, with the visual entry that defines it.
export const secondOpinionDialog = { entry: 'SecondOpinionDialog', element: names.custom('second-opinion') };

// A second process, whose case page has areas, so parts can send each other messages.
export const PROCESS_WITH_AREAS = 'TaxiInvoice';
