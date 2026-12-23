// Which properties the host sets on which web component. The kit of a module turns them into the
// props of its part, and adds the functions every web component gets, such as sendTo.
import type { WorkflowModule } from './registry.js';

/**
 * Where a web component is drawn. An area of the page of a user task or a case gets its area, also
 * the one web component of the whole page, which gets 'all'. A dialog and every other visual part,
 * for example a button of the header, get no area.
 */
export type PlaceOfAPart = 'page' | 'dialog' | 'other';

/**
 * The properties of one web component. Those of the host, `language` and `currentUser`, go to
 * every web component; the part adds `userTask` or `workflow` on a page, `workflowModule` and
 * `data` in a dialog, and `workflowModule` and what its extension point defines elsewhere.
 */
export function propertiesOfThePart(
  place: PlaceOfAPart,
  area: string,
  ofTheHost: Record<string, unknown>,
  ofThePart: Record<string, unknown>,
): Record<string, unknown> {
  return place === 'page' ? { ...ofTheHost, ...ofThePart, area } : { ...ofTheHost, ...ofThePart };
}

/** The properties of the part in a dialog: the module and what `openDialog` handed over. */
export const propertiesOfADialog = (workflowModule: WorkflowModule | undefined, data: unknown) => ({ workflowModule, data });
