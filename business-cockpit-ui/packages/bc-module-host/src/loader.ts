// The one place of the cockpit that calls import() for a part of a module. A list, a page or the
// header only asks it for an entry of a module and gets a promise of the entry's exports.
import { MANIFEST_FILE_NAME, entryUrl, readManifest, type BcManifest } from '@acme/bc-module-kit';
import type { Registry } from './registry.js';

/** After this time the loader reads a manifest again before it asks a part of the module. */
export const MANIFEST_RECHECK_MS = 60_000;

export interface LoaderOptions {
  registry: Registry;
  /** The web path of a module, below which its manifest and its files lie. */
  modulePath: (moduleId: string) => string;
  fetch: typeof fetch;
  importModule: (url: string) => Promise<unknown>;
  manifestRecheckMs: number;
  onNewBuild?: (moduleId: string, manifest: BcManifest, previous: BcManifest) => void;
  logger: Pick<Console, 'warn' | 'error'>;
}

export interface Loader {
  /**
   * The manifest of a module, or undefined when the module has none or nothing to load. With
   * recheck false, a manifest the loader holds is taken as it is, however old it is.
   */
  readManifest(moduleId: string, recheck?: boolean): Promise<BcManifest | undefined>;
  /**
   * The exports of an entry, or undefined when the manifest does not name it. The ask of a data
   * entry rechecks the manifest. The load of the visual entry it answered does not, so both come
   * from the same build, and one ask reads the manifest at most once.
   */
  loadEntry(moduleId: string, entry: string, recheck?: boolean): Promise<unknown>;
  /** The address of the manifest, for messages and for the entries' addresses. */
  manifestUrlOf(moduleId: string): string;
  /**
   * Before the user tries again: the next ask reads the manifest again. A failed load is never
   * kept, so the entry is imported again as well.
   */
  readTheManifestAgain(moduleId: string): void;
}

interface StateOfAModule {
  manifest?: BcManifest;
  readAt: number;
  reading?: Promise<BcManifest | undefined>;
  hasNoManifest: boolean;
  entries: Map<string, Promise<unknown>>;
}

/** A manifest without build version and build timestamp is compared by its files, which carry a hash. */
function isAnotherBuild(previous: BcManifest, manifest: BcManifest): boolean {
  if (previous.buildVersion !== manifest.buildVersion || previous.buildTimestamp !== manifest.buildTimestamp) {
    return true;
  }
  const hasBuildFields = manifest.buildVersion !== undefined || manifest.buildTimestamp !== undefined;
  return !hasBuildFields && JSON.stringify(previous.entries) !== JSON.stringify(manifest.entries);
}

export function createLoader(options: LoaderOptions): Loader {
  const states = new Map<string, StateOfAModule>();
  const stateOf = (moduleId: string) => {
    let state = states.get(moduleId);
    if (!state) {
      state = { readAt: 0, hasNoManifest: false, entries: new Map() };
      states.set(moduleId, state);
    }
    return state;
  };
  const manifestUrlOf = (moduleId: string) =>
    new URL(MANIFEST_FILE_NAME, new URL(options.modulePath(moduleId), globalThis.location?.href ?? 'http://localhost/')).href;

  async function fetchTheManifest(moduleId: string, state: StateOfAModule): Promise<BcManifest | undefined> {
    const url = manifestUrlOf(moduleId);
    let response: Response;
    try {
      response = await options.fetch(url, { cache: 'no-cache' });
    } catch (error) {
      if (state.manifest) {
        options.logger.warn(`The manifest of module ${moduleId} could not be read again; the loader goes on with the one it has.`, error);
        return state.manifest;
      }
      throw error;
    }
    if (response.status === 404) {
      state.hasNoManifest = true;
      return undefined;
    }
    if (!response.ok) {
      if (state.manifest) {
        return state.manifest;
      }
      throw new Error(`The manifest of module ${moduleId} could not be read: ${url} answered ${response.status}.`);
    }
    const manifest = readManifest(await response.text());
    const previous = state.manifest;
    if (previous && isAnotherBuild(previous, manifest)) {
      state.entries.clear();
      options.onNewBuild?.(moduleId, manifest, previous);
    }
    state.manifest = manifest;
    state.readAt = Date.now();
    return manifest;
  }

  async function readTheManifest(moduleId: string, recheck = true): Promise<BcManifest | undefined> {
    const module = await options.registry.get(moduleId);
    if (!module?.uri) {
      return undefined;
    }
    const state = stateOf(moduleId);
    if (state.hasNoManifest) {
      return undefined;
    }
    const isFresh = state.manifest && Date.now() - state.readAt < options.manifestRecheckMs;
    if (state.manifest && (isFresh || !recheck)) {
      return state.manifest;
    }
    state.reading ??= fetchTheManifest(moduleId, state).finally(() => (state.reading = undefined));
    return state.reading;
  }

  async function loadEntry(moduleId: string, entry: string, recheck = true): Promise<unknown> {
    const manifest = await readTheManifest(moduleId, recheck);
    if (!manifest || manifest.entries[entry] === undefined) {
      return undefined;
    }
    const entries = stateOf(moduleId).entries;
    let loading = entries.get(entry);
    if (!loading) {
      // The promise goes into the map in the same step as import(), so every caller shares one load.
      loading = options.importModule(entryUrl(manifest, entry, manifestUrlOf(moduleId))!);
      entries.set(entry, loading);
      const thisLoad = loading;
      // A failed load is not kept, so trying again really asks the server again.
      loading.catch(() => entries.get(entry) === thisLoad && entries.delete(entry));
    }
    return loading;
  }

  const readTheManifestAgain = (moduleId: string) => {
    stateOf(moduleId).readAt = 0;
  };

  return { readManifest: readTheManifest, loadEntry, manifestUrlOf, readTheManifestAgain };
}
