import type { Workflow } from '../api/generated/official-gui-api';

// One value of the information about the open case in the header, as text in the user's language.
export type ValueOfTheCase = (workflow: Workflow, language: string) => string | undefined;

// The information about the open case that the application header shows (`Q-WORKFLOW-HEADER-INFO`).
// The interview chose none. Never add the case title or the business id: the page of the case shows
// them itself.
export const caseHeaderInformation: ValueOfTheCase[] = [];
