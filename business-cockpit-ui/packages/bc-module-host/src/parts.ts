// Every part of a module comes into the page in three steps: ask the data entry, load the visual
// entry that defines the web components, and draw them.
import {
  AREA_ALL,
  HEADER,
  PAGE_AREAS,
  USER_TASK_FORM,
  WORKFLOW_PAGE,
  type BcElementRef,
  type BcPageParts,
  type CurrentUser,
  type UserTask,
  type Workflow,
} from '@acme/bc-module-kit';
import { actionsOfTheDialogs, type OpenDialogFrame, type WhenADialogFails } from './actions.js';
import { answerRequestsOfAPage, type ActionHandler } from './answers.js';
import { problemOfTheName } from './elementNameCheck.js';
import { exportNameOf } from './entryNames.js';
import { ALREADY_DEFINED, BcHostError, CREATE_FAILED, NOT_DEFINED_IN_TIME, WRONG_ELEMENT_NAME } from './errors.js';
import type { Loader } from './loader.js';
import { propertiesOfThePart, type PlaceOfAPart } from './properties.js';
import type { Registry } from './registry.js';

export interface DrawnPart {
  /** Area -> the web component drawn there. */
  elements: Map<string, HTMLElement>;
  /** Sets properties on every web component of the part again. */
  update(properties: Record<string, unknown>): void;
  remove(): void;
}

export interface PartsOptions {
  registry: Registry;
  loader: Loader;
  whenDefinedTimeoutMs: number;
  actions: Record<string, ActionHandler>;
  /** Draws the modal frame of a dialog. Without it, the host answers no action of the dialogs. */
  openDialogFrame?: OpenDialogFrame;
  /** Shows a note about a dialog that cannot be shown. */
  whenADialogFails?: WhenADialogFails;
  /** Set on every web component, for example language and currentUser. */
  properties: Record<string, unknown>;
  /** The areas this cockpit lays out, in their order. */
  areas: readonly string[];
  logger: Pick<Console, 'warn' | 'error'>;
}

export function createParts(options: PartsOptions) {
  const { registry, loader, logger } = options;
  // The properties of the host can change while parts are shown, for example the language. So the
  // host keeps its own copy and knows every part it has drawn and not removed yet.
  const propertiesOfTheHost = { ...options.properties };
  const partsOnThePage = new Set<DrawnPart>();
  // Which build of which module defined a name, so a new build with an old name is noticed.
  const buildThatDefined = new Map<string, string>();

  const buildOf = async (moduleId: string) => {
    const manifest = await loader.readManifest(moduleId, false);
    return `${moduleId} ${JSON.stringify([manifest?.buildVersion, manifest?.buildTimestamp, manifest?.entries])}`;
  };

  const filesWithoutTheFunction = new WeakSet<object>();

  /** Step 1: calls the function of a data entry. undefined: the module has no answer. */
  async function ask(moduleId: string, entry: string, args: unknown[] = []): Promise<unknown> {
    const exportName = exportNameOf(entry);
    if (!exportName) {
      throw new Error(`${entry} is no data entry of this cockpit.`);
    }
    const exports = (await loader.loadEntry(moduleId, entry)) as Record<string, unknown> | undefined;
    if (exports === undefined) {
      return undefined;
    }
    const theFunction = exports[exportName];
    if (typeof theFunction !== 'function') {
      // Once for each loaded file, so asking again and again does not fill the console.
      if (filesWithoutTheFunction.has(exports)) return undefined;
      filesWithoutTheFunction.add(exports);
      logger.warn(`Module ${moduleId} names the entry ${entry}, but its file exports no function ${exportName}.`);
      return undefined;
    }
    return theFunction(...args);
  }

  async function checkTheNames(moduleId: string, names: string[]) {
    const allIds = (await registry.modules()).map((module) => module.id);
    for (const name of names) {
      const problem = problemOfTheName(name, moduleId, allIds);
      if (problem) {
        logger.error(problem);
        throw new BcHostError(WRONG_ELEMENT_NAME, moduleId, problem, name);
      }
    }
  }

  /** Step 2: loads the visual entry unless the current build defined every name already. */
  async function load(moduleId: string, entry: string, names: string[]): Promise<void> {
    await checkTheNames(moduleId, names);
    const build = await buildOf(moduleId);
    // Only a name noted for another build is one of an earlier build. A visual entry often defines
    // more web components than one part draws, for example every button of the header. Such a name
    // is defined, but not noted yet, and it belongs to the build the loader holds now.
    const definedEarlier = names.find((name) => customElements.get(name) && buildThatDefined.has(name) && buildThatDefined.get(name) !== build);
    if (definedEarlier) {
      const message = `Module ${moduleId} was updated, and ${definedEarlier} is defined by its earlier build. Reload the page to show the new version.`;
      logger.error(message);
      throw new BcHostError(ALREADY_DEFINED, moduleId, message, definedEarlier);
    }
    if (names.every((name) => customElements.get(name))) {
      names.forEach((name) => buildThatDefined.set(name, build));
      return;
    }
    await loader.loadEntry(moduleId, entry, false);
    await Promise.all(names.map((name) => waitUntilDefined(moduleId, entry, name).then(() => buildThatDefined.set(name, build))));
  }

  /** Waits for one web component, with a time limit. The timer stops once the name is defined. */
  function waitUntilDefined(moduleId: string, entry: string, name: string): Promise<unknown> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tooLate = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const message = `Module ${moduleId}: the entry ${entry} did not define ${name} within ${options.whenDefinedTimeoutMs} ms.`;
        logger.error(message);
        reject(new BcHostError(NOT_DEFINED_IN_TIME, moduleId, message, name));
      }, options.whenDefinedTimeoutMs);
    });
    return Promise.race([customElements.whenDefined(name), tooLate]).finally(() => clearTimeout(timer));
  }

  /** The areas of an answer this cockpit shows: those it knows, or else 'all'. */
  function pickAreas(element: BcPageParts['element']): Record<string, string> {
    if (typeof element === 'string') {
      return { [AREA_ALL]: element };
    }
    const known = options.areas.filter((area) => element[area]);
    if (known.length > 0) {
      return Object.fromEntries(known.map((area) => [area, element[area]]));
    }
    return element[AREA_ALL] ? { [AREA_ALL]: element[AREA_ALL] } : {};
  }

  /**
   * Creates one web component. A constructor that throws does not reach the caller of
   * createElement: the browser reports the error and returns a plain element instead. So the host
   * checks the class of what it got. On a failure it removes what it created before for this part.
   */
  function createTheElement(moduleId: string, name: string, removeTheOthers: () => void): HTMLElement {
    let element: HTMLElement | undefined;
    try {
      element = document.createElement(name);
    } catch {
      element = undefined;
    }
    const definition = customElements.get(name);
    if (!element || !definition || !(element instanceof definition)) {
      removeTheOthers();
      const message = `Module ${moduleId}: the web component ${name} could not be created.`;
      logger.error(message);
      throw new BcHostError(CREATE_FAILED, moduleId, message, name);
    }
    return element;
  }

  /** Step 3: creates the web components, one per area, sets their properties and answers them. */
  function draw(
    moduleId: string,
    areas: Record<string, string>,
    container: Element,
    properties: Record<string, unknown>,
    place: PlaceOfAPart = 'page',
  ): DrawnPart {
    const page = answerRequestsOfAPage(moduleId, actions);
    const elements = new Map<string, HTMLElement>();
    for (const [area, name] of Object.entries(areas)) {
      const element = createTheElement(moduleId, name, () => elements.forEach((created) => created.parentElement?.remove()));
      Object.assign(element, propertiesOfThePart(place, area, propertiesOfTheHost, properties));
      page.listenTo(element, area);
      const section = document.createElement('section');
      section.dataset.bcArea = area;
      section.append(element);
      container.append(section);
      elements.set(area, element);
    }
    const drawn: DrawnPart = {
      elements,
      update: (changed) => elements.forEach((element) => Object.assign(element, changed)),
      remove: () => {
        partsOnThePage.delete(drawn);
        elements.forEach((element) => element.parentElement?.remove());
        page.forget();
      },
    };
    partsOnThePage.add(drawn);
    return drawn;
  }

  /**
   * Changes properties of the host, for example `language` after the user chose another one. Every
   * web component on the page gets them at once, and every part drawn later starts with them.
   */
  function changeTheHostProperties(changed: Record<string, unknown>) {
    Object.assign(propertiesOfTheHost, changed);
    partsOnThePage.forEach((part) => part.update(changed));
  }

  // The actions of the cockpit, and the dialogs, which the host opens with its own steps.
  const actions: Record<string, ActionHandler> = { ...options.actions, ...actionsOfTheDialogs({ registry, load, draw }, options.openDialogFrame, options.whenADialogFails) };

  async function showPage(moduleId: string, entry: string, data: Record<string, unknown>, container: Element, properties = {}) {
    const parts = (await ask(moduleId, entry, Object.values(data))) as BcPageParts | undefined;
    if (!parts) {
      return undefined;
    }
    const areas = pickAreas(parts.element);
    await load(moduleId, parts.entry, Object.values(areas));
    return draw(moduleId, areas, container, { ...data, ...properties });
  }

  return {
    ask,
    load,
    draw,
    pickAreas,
    changeTheHostProperties,
    showUserTask: (moduleId: string, userTask: UserTask, container: Element, properties?: Record<string, unknown>) =>
      showPage(moduleId, USER_TASK_FORM, { userTask }, container, properties),
    showWorkflow: (moduleId: string, workflow: Workflow, container: Element, properties?: Record<string, unknown>) =>
      showPage(moduleId, WORKFLOW_PAGE, { workflow }, container, properties),
    /** Asks every module of the registry for its buttons of the header and draws them in order. */
    async showHeader(currentUser: CurrentUser, container: Element): Promise<DrawnPart[]> {
      const drawn: DrawnPart[] = [];
      for (const module of await registry.modules()) {
        const refs = ((await ask(module.id, HEADER, [currentUser])) as BcElementRef[] | undefined) ?? [];
        for (const ref of refs) {
          await load(module.id, ref.entry, [ref.element]);
          drawn.push(draw(module.id, { [AREA_ALL]: ref.element }, container, { workflowModule: module, currentUser }, 'other'));
        }
      }
      return drawn;
    },
  };
}

export const DEFAULT_AREAS = PAGE_AREAS;
