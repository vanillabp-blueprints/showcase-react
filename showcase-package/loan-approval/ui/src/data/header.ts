// Data entry Header: the buttons this module puts into the header of the cockpit. Plain
// TypeScript, it imports no framework. Header is an entry of the module's own, not one of the four
// every cockpit knows. So the build names it for bc-check-entries with --data-entry Header.
//
// A cockpit with a header asks this entry of every module the user may see. Seeing the module is
// not enough for the button: it is for advisors only. So this function checks the group in the
// groups of the user signed in. The check decides what the user sees, not what the user may do.
//
// A cockpit without a header never asks this entry and never loads it. The module still works
// there, only without the button.

import type { BcPageParts, GuiApiData } from '@acme/bc-module-kit';
import { ADVISORS, OVERDRAFT_FORM, OVERDRAFT_FORM_ELEMENTS, START_FORM, START_FORM_ELEMENTS } from '@loan-approval';

/** A group of the user signed in, as the GUI API of the cockpit answers it. */
type Group = { id: string };

const isAdvisor = (currentUser: GuiApiData): boolean =>
  ((currentUser.groups ?? []) as Group[]).some((group) => group?.id === ADVISORS);

/** undefined: no button for this user, because nobody is logged in or the user is no advisor. */
export const header = (currentUser: GuiApiData | undefined): BcPageParts[] | undefined => {
  if (!currentUser?.id) return undefined;
  if (!isAdvisor(currentUser)) return undefined;
  return [
    { entry: START_FORM, element: START_FORM_ELEMENTS.button },
    { entry: OVERDRAFT_FORM, element: OVERDRAFT_FORM_ELEMENTS.button },
  ];
};
