// Data entry Header: the buttons this module puts into the header of the cockpit. Plain
// TypeScript, it imports no framework. Header is an entry of the module's own, not one of the four
// every cockpit knows. So the build names it for bc-check-entries with --data-entry Header.
//
// A cockpit with a header asks this entry of every module the user may see. Seeing the module is
// not enough for the button: it is for risk managers only, and a risk analyst sees the module as
// well. So this function checks the group in the groups of the user signed in. The check decides
// what the user sees, not what the user may do.
//
// A cockpit without a header never asks this entry and never loads it. The module still works
// there, only without the button.

import type { BcPageParts, GuiApiData } from '@acme/bc-module-kit';
import { RISK_MANAGERS, START_REVIEW, START_REVIEW_ELEMENTS } from '@loan-maintenance';

/** A group of the user signed in, as the GUI API of the cockpit answers it. */
type Group = { id: string };

const isRiskManager = (currentUser: GuiApiData): boolean =>
  ((currentUser.groups ?? []) as Group[]).some((group) => group?.id === RISK_MANAGERS);

/** undefined: no button for this user, because nobody is logged in or the user is no risk manager. */
export const header = (currentUser: GuiApiData | undefined): BcPageParts[] | undefined => {
  if (!currentUser?.id) return undefined;
  if (!isRiskManager(currentUser)) return undefined;
  return [{ entry: START_REVIEW, element: START_REVIEW_ELEMENTS.button }];
};
