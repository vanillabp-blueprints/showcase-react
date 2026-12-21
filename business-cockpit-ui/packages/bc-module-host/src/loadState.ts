// Ask, load and draw, step by step, with a state the user interface shows for each step. The steps
// stand alone: each one has its own loading state and its own error, on every page and extension
// point. A framework of the user interface only draws the states this file reports.
import { BcManifestError } from '@acme/bc-module-kit';
import { BAD_MANIFEST, BcHostError } from './errors.js';
import type { ModuleHost } from './index.js';
import type { DrawnPart } from './parts.js';
import type { PlaceOfAPart } from './properties.js';

/** The import of a data entry or a visual entry failed, or reading the manifest failed. */
export const LOAD_FAILED = 'LOAD_FAILED';

export type PartStep = 'ask' | 'load' | 'draw';

export type PartState =
  /** The data entry (ask) or the visual entry (load) is being loaded. */
  | { status: 'loading'; step: PartStep }
  | { status: 'shown' }
  /** The function of the data entry answered undefined: the module has no part here. No error. */
  | { status: 'notMine' }
  | {
      status: 'failed';
      step: PartStep;
      /** LOAD_FAILED, BAD_MANIFEST, or the code of a BcHostError, such as NOT_DEFINED_IN_TIME. */
      problem: string;
      moduleId: string;
      /** The data entry when the ask failed, the visual entry when the load failed. */
      entry: string;
      element?: string;
      /** How often it failed so far. After the second failure, a reload of the page is offered. */
      failures: number;
      error: unknown;
    };

/** One visual entry and the web components it defines, by area. */
export interface PartToDraw {
  entry: string;
  areas: Record<string, string>;
}

export interface PartRequest {
  moduleId: string;
  dataEntry: string;
  /** The arguments of the function of the data entry, for example the user task. */
  args: unknown[];
  container: Element;
  /** Set on every web component, together with the properties of the host. */
  properties: Record<string, unknown>;
  /** A page gives each web component its area; a dialog and any other part get none. By default a page. */
  place?: PlaceOfAPart;
  /** Turns the answer of the data entry into what is drawn; an empty list when nothing is. */
  partsOf: (answer: unknown) => PartToDraw[];
  onState: (state: PartState) => void;
}

export interface PartOnThePage {
  /** Asks the loader again. It reads the manifest again and imports a failed entry again. */
  retry(): void;
  /** Removes what was drawn. A state that comes later is not reported any more. */
  remove(): void;
  /**
   * Sets new properties on every web component drawn, without drawing them again, so a form keeps
   * the input of the user. A part drawn later gets them as well.
   */
  update(properties: Record<string, unknown>): void;
}

type StepsOfTheHost = Pick<ModuleHost, 'ask' | 'load' | 'draw' | 'readTheManifestAgain'>;

/** The problem a failed step reports: the code of a BcHostError, BAD_MANIFEST or LOAD_FAILED. */
export function problemOf(error: unknown) {
  if (error instanceof BcHostError) return error.code;
  return error instanceof BcManifestError ? BAD_MANIFEST : LOAD_FAILED;
}

export function showStepByStep(host: StepsOfTheHost, request: PartRequest): PartOnThePage {
  const { moduleId } = request;
  let { properties } = request;
  let drawn: DrawnPart[] = [];
  let failures = 0;
  let isRemoved = false;
  const report = (state: PartState) => !isRemoved && request.onState(state);
  const removeWhatWasDrawn = () => {
    drawn.forEach((part) => part.remove());
    drawn = [];
  };

  async function askLoadAndDraw() {
    let step: PartStep = 'ask';
    let entry = request.dataEntry;
    try {
      report({ status: 'loading', step });
      const answer = await host.ask(moduleId, request.dataEntry, request.args);
      // An answer whose areas this cockpit does not know has nothing to draw here, the same as undefined.
      const parts = answer === undefined ? [] : request.partsOf(answer).filter((part) => Object.keys(part.areas).length > 0);
      if (parts.length === 0) {
        report({ status: 'notMine' });
        return;
      }
      step = 'load';
      // When the build the loader holds defined every name already, the parts are drawn at once,
      // without a loading state.
      const namesOfAllParts = parts.flatMap((part) => Object.values(part.areas));
      if (!namesOfAllParts.every((name) => customElements.get(name))) report({ status: 'loading', step });
      // All parts load at the same time. Parts of one visual entry share the one load of the loader.
      await Promise.all(
        parts.map((part) =>
          host.load(moduleId, part.entry, Object.values(part.areas)).catch((error: unknown) => {
            entry = part.entry;
            throw error;
          }),
        ),
      );
      if (isRemoved) return;
      step = 'draw';
      for (const part of parts) {
        entry = part.entry;
        drawn.push(host.draw(moduleId, part.areas, request.container, properties, request.place));
      }
      report({ status: 'shown' });
    } catch (error) {
      removeWhatWasDrawn();
      failures += 1;
      const element = error instanceof BcHostError ? error.element : undefined;
      report({ status: 'failed', step, problem: problemOf(error), moduleId, entry, element, failures, error });
    }
  }

  void askLoadAndDraw();
  return {
    retry: () => {
      removeWhatWasDrawn();
      host.readTheManifestAgain(moduleId);
      void askLoadAndDraw();
    },
    remove: () => {
      isRemoved = true;
      removeWhatWasDrawn();
    },
    update: (newProperties) => {
      properties = newProperties;
      drawn.forEach((part) => part.update(newProperties));
    },
  };
}
