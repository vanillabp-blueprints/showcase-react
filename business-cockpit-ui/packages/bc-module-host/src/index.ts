// The module host of the ACME Business Cockpit: the registry of the modules, and the one loader of
// their parts. The user interface loads every part of a module through it, and so do the tests of
// a workflow module, without a running cockpit.
import type { BcManifest } from '@acme/bc-module-kit';
import { createLoader, MANIFEST_RECHECK_MS, type Loader } from './loader.js';
import { createRegistry, registrySourcesOfTheGuiApi, type Registry, type WorkflowModule } from './registry.js';

export { MANIFEST_RECHECK_MS } from './loader.js';
export type { WorkflowModule } from './registry.js';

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
}

export interface ModuleHost extends Loader {
  registry: Registry;
}

// The address is known at run time only, so the bundler of the cockpit must leave it alone.
const importTheEntry = (url: string): Promise<unknown> => import(/* @vite-ignore */ /* webpackIgnore: true */ url);

export function createModuleHost(options: ModuleHostOptions = {}): ModuleHost {
  const fetchFunction = options.fetch ?? globalThis.fetch.bind(globalThis);
  const sourcesOfTheCockpit = registrySourcesOfTheGuiApi(options.guiApiBasePath ?? '/gui/api/v1', fetchFunction);
  const registry = createRegistry({
    loadModules: options.modules ? () => options.modules! : (options.loadModules ?? sourcesOfTheCockpit.loadModules),
    loadModule: options.loadModule ?? (options.modules ? () => undefined : sourcesOfTheCockpit.loadModule),
  });
  const loader = createLoader({
    registry,
    modulePath: options.modulePath ?? ((moduleId) => `/wm/${encodeURIComponent(moduleId)}/`),
    fetch: fetchFunction,
    importModule: options.importModule ?? importTheEntry,
    manifestRecheckMs: options.manifestRecheckMs ?? MANIFEST_RECHECK_MS,
    onNewBuild: options.onNewBuild,
    logger: options.logger ?? console,
  });
  return { registry, ...loader };
}
