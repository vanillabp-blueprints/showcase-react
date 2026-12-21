import { createElementNames } from '@acme/bc-module-kit';
import { BUILD_ID, WORKFLOW_MODULE_ID } from './bc-build.js';

export const names = createElementNames(WORKFLOW_MODULE_ID, BUILD_ID);

export const PROCESS = 'LoanApproval';
export const TASK = 'assessRisk';
