// The actions of the minimum set the host answers itself, beside the messages between areas: it
// opens the dialog of a module and closes it again. The cockpit gives only the frame of the
// dialog, in its own look. Every other action of the minimum set needs the GUI API or the router
// of the cockpit, so the cockpit passes it in as an ActionHandler.
import { ACTIONS, AREA_ALL } from '@acme/bc-module-kit';
import type { ActionHandler } from './answers.js';
import type { DrawnPart } from './parts.js';
import type { PlaceOfAPart } from './properties.js';
import { propertiesOfADialog } from './properties.js';
import type { Registry } from './registry.js';
import { problemOf } from './loadState.js';

/** The modal frame of a dialog, which the cockpit draws. The host puts the web component into `container`. */
export interface DialogFrame {
  container: Element;
  /** Removes the frame. The host calls it after it removed the web component. */
  close(): void;
}

/**
 * Opens a modal frame for a dialog of the module. `whenDismissed` is called when the user closes
 * the frame without the dialog, for example with Escape; the dialog then closes with no result.
 */
export type OpenDialogFrame = (moduleId: string, whenDismissed: () => void) => DialogFrame | Promise<DialogFrame>;

/** A dialog the host could not show, for example because its name lacks the prefix of its module. */
export interface DialogFailure {
  /** The code of the problem, as a part on a page reports it, for example WRONG_ELEMENT_NAME. */
  problem: string;
  moduleId: string;
  entry: string;
  element: string;
  error: unknown;
}

/** Shows the user a note about a dialog the host could not show. */
export type WhenADialogFails = (failure: DialogFailure) => void;

interface StepsForADialog {
  registry: Registry;
  load(moduleId: string, entry: string, names: string[]): Promise<void>;
  draw(moduleId: string, areas: Record<string, string>, container: Element, properties: Record<string, unknown>, place: PlaceOfAPart): DrawnPart;
}

/** The actions `cockpit.openDialog` and `cockpit.closeDialog`; none without a frame of the cockpit. */
export function actionsOfTheDialogs(
  steps: StepsForADialog,
  openDialogFrame: OpenDialogFrame | undefined,
  whenADialogFails: WhenADialogFails = () => {},
): Record<string, ActionHandler> {
  if (!openDialogFrame) {
    return {};
  }
  // The web component of each open dialog, and how it closes with a result.
  const closeTheDialogOf = new WeakMap<HTMLElement, (result: unknown) => void>();

  const openDialog: ActionHandler = async ({ element, entry, data }, { moduleId }) => {
    const name = String(element);
    // The part that asked gets the error as its answer. The user gets a note from the cockpit, as for
    // any part that cannot be shown, because the part may not show one.
    const tellTheUser = (error: unknown) => whenADialogFails({ problem: problemOf(error), moduleId, entry: String(entry), element: name, error });
    try {
      await steps.load(moduleId, String(entry), [name]);
    } catch (error) {
      tellTheUser(error);
      throw error;
    }
    const workflowModule = await steps.registry.get(moduleId);
    return new Promise((resolve, reject) => {
      let isClosed = false;
      let drawn: DrawnPart | undefined;
      let frame: DialogFrame | undefined;
      const closeWith = (result: unknown) => {
        if (isClosed) return;
        isClosed = true;
        resolve(result);
        // The dialog's own request to close gets its answer first; only then the dialog goes.
        setTimeout(() => {
          drawn?.remove();
          frame?.close();
        });
      };
      Promise.resolve(openDialogFrame(moduleId, () => closeWith(undefined)))
        .then((openedFrame) => {
          frame = openedFrame;
          drawn = steps.draw(moduleId, { [AREA_ALL]: name }, openedFrame.container, propertiesOfADialog(workflowModule, data), 'dialog');
          closeTheDialogOf.set(drawn.elements.get(AREA_ALL)!, closeWith);
        })
        .catch((error: unknown) => {
          frame?.close();
          tellTheUser(error);
          reject(error);
        });
    });
  };

  const closeDialog: ActionHandler = ({ result }, { element }) => {
    // A part that is no dialog has nothing to close.
    closeTheDialogOf.get(element)?.(result);
  };

  return { [ACTIONS.COCKPIT_OPEN_DIALOG]: openDialog, [ACTIONS.COCKPIT_CLOSE_DIALOG]: closeDialog };
}
