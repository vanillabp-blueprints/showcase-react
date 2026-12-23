// The module host of the ACME Business Cockpit: the registry of the modules, and the one loader of
// their parts. The user interface loads every part of a module through it, and so do the tests of
// a workflow module, without a running cockpit.
import type { BcManifest } from '@acme/bc-module-kit';
import { createLoader, MANIFEST_RECHECK_MS, type Loader } from './loader.js';
import { createRegistry, registrySourcesOfTheGuiApi, type Registry, type WorkflowModule } from './registry.js';
import type { ActionHandler } from './answers.js';
import type { OpenDialogFrame, WhenADialogFails } from './actions.js';
import { DEFAULT_WHEN_DEFINED_TIMEOUT_MS } from './errors.js';
import { createBuildListeners, type NewBuildListener } from './builds.js';
import { createParts, DEFAULT_AREAS } from './parts.js';
import { createAddresses, type RowWithAnAddress } from './addresses.js';

export { MANIFEST_RECHECK_MS } from './loader.js';
export type { WorkflowModule } from './registry.js';
export type { NewBuildListener } from './builds.js';
export type { RowWithAnAddress } from './addresses.js';
export type { ActionContext, ActionHandler } from './answers.js';
export type { DialogFailure, DialogFrame, OpenDialogFrame, WhenADialogFails } from './actions.js';
export type { PlaceOfAPart } from './properties.js';
export type { DrawnPart } from './parts.js';
export { problemOfTheName } from './elementNameCheck.js';
export { exportNameOf } from './entryNames.js';
export { ALREADY_DEFINED, BAD_MANIFEST, BcActionError, BcHostError, BcRefusedError, CREATE_FAILED, DEFAULT_WHEN_DEFINED_TIMEOUT_MS, NOT_DEFINED_IN_TIME, WRONG_ELEMENT_NAME } from './errors.js';
export { LOAD_FAILED, showStepByStep } from './loadState.js';
export type { PartOnThePage, PartRequest, PartState, PartStep, PartToDraw } from './loadState.js';

export interface ModuleHostOptions {
  /** The base path of the GUI API, for the default registry. */
  guiApiBasePath?: string;
  /** The modules, when the caller knows them already, for example in a test. */
  modules?: WorkflowModule[];
  loadModules?: () => WorkflowModule[] | Promise<WorkflowModule[]>;
  loadModule?: (moduleId: string) => WorkflowModule | undefined | Promise<WorkflowModule | undefined>;
  /** The web path of a module; the cockpit serves each module below /wm/<id>/. */
  modulePath?: (moduleId: string) => string;
  fetch?: typeof fetch;
  /** Loads an ES module. A test may replace it; the cockpit keeps the default. */
  importModule?: (url: string) => Promise<unknown>;
  manifestRecheckMs?: number;
  onNewBuild?: (moduleId: string, manifest: BcManifest, previous: BcManifest) => void;
  logger?: Pick<Console, 'warn' | 'error'>;
  /** How long the host waits for a visual entry to define its web components. */
  whenDefinedTimeoutMs?: number;
  /** The cockpit's answers to the actions of the parts, by action name. Others get UNKNOWN_ACTION. */
  actions?: Record<string, ActionHandler>;
  /** Draws the modal frame of a dialog of a module. Without it, the dialogs get UNKNOWN_ACTION. */
  openDialogFrame?: OpenDialogFrame;
  /** Shows the user a note about a dialog that cannot be shown; the console gets the error anyway. */
  whenADialogFails?: WhenADialogFails;
  /** Set on every web component, for example language and currentUser. changeTheHostProperties changes them later. */
  properties?: Record<string, unknown>;
  /** The areas this cockpit lays out; by default those of the types library. */
  areas?: readonly string[];
}

export interface ModuleHost extends Loader, ReturnType<typeof createParts> {
  registry: Registry;
  /** Listens for new builds of the modules; the answer stops listening. */
  whenANewBuildComes(listener: NewBuildListener): () => void;
  /** The address of a user task or a case: its whole `uiUri`, or the path below its module. */
  addressOf(row: RowWithAnAddress): string;
}

// The address is known at run time only, so the bundler of the cockpit must leave it alone.
const importTheEntry = (url: string): Promise<unknown> => import(/* @vite-ignore */ /* webpackIgnore: true */ url);

export function createModuleHost(options: ModuleHostOptions = {}): ModuleHost {
  const fetchFunction = options.fetch ?? globalThis.fetch.bind(globalThis);
  const sourcesOfTheCockpit = registrySourcesOfTheGuiApi(options.guiApiBasePath ?? '/gui/api/v1', fetchFunction);
  const registry = createRegistry(
    {
      loadModules: options.modules ? () => options.modules! : (options.loadModules ?? sourcesOfTheCockpit.loadModules),
      loadModule: options.loadModule ?? (options.modules ? () => undefined : sourcesOfTheCockpit.loadModule),
    },
    options.logger ?? console,
  );
  const builds = createBuildListeners();
  if (options.onNewBuild) builds.whenANewBuildComes(options.onNewBuild);
  const modulePath = options.modulePath ?? ((moduleId: string) => `/wm/${encodeURIComponent(moduleId)}/`);
  const loader = createLoader({
    registry,
    modulePath,
    fetch: fetchFunction,
    importModule: options.importModule ?? importTheEntry,
    manifestRecheckMs: options.manifestRecheckMs ?? MANIFEST_RECHECK_MS,
    onNewBuild: builds.tell,
    logger: options.logger ?? console,
  });
  const parts = createParts({
    registry,
    loader,
    whenDefinedTimeoutMs: options.whenDefinedTimeoutMs ?? DEFAULT_WHEN_DEFINED_TIMEOUT_MS,
    actions: options.actions ?? {},
    openDialogFrame: options.openDialogFrame,
    whenADialogFails: options.whenADialogFails,
    properties: options.properties ?? {},
    areas: options.areas ?? DEFAULT_AREAS,
    logger: options.logger ?? console,
  });
  return { registry, ...loader, ...parts, ...createAddresses(modulePath), whenANewBuildComes: builds.whenANewBuildComes };
}
