// Loads the cell entry of a module once and hands it to every cell. The probe serves the builds
// below /probe-cells/<framework>/build-<n>/, each with its cell-manifest.json. A new build is
// simulated with `newBuild()`: the cells drop the entry of the old build and mount with the new one.
// The real cockpit would notice a new build when it reads the manifest again, see module-loading.md.

export type CellFramework = 'react' | 'vue' | 'angular';

export interface CellProps {
  row: { id: string; businessId?: string; workflowModuleId: string; details?: unknown };
  language: string;
}

/** What a module exports for a cell: three plain functions, no web component. */
export interface CellEntry {
  mount(place: HTMLElement, props: CellProps): unknown;
  update(handle: unknown, props: CellProps): void;
  unmount(handle: unknown): void;
}

interface CellManifest {
  buildVersion: string;
  entries: { Cell: string };
}

const buildOf: Record<CellFramework, number> = { react: 1, vue: 1, angular: 1 };
const loading = new Map<string, Promise<CellEntry>>();
const loaded = new Map<CellFramework, CellEntry>();
const listeners = new Set<() => void>();

async function loadTheEntry(framework: CellFramework, build: number): Promise<CellEntry> {
  const folder = `/probe-cells/${framework}/build-${build}/`;
  const manifest = (await (await fetch(`${folder}cell-manifest.json`, { cache: 'no-cache' })).json()) as CellManifest;
  return (await import(/* @vite-ignore */ `${folder}${manifest.entries.Cell}`)) as CellEntry;
}

/** The entry of the current build, or undefined while it loads. Starts the load the first time. */
export function cellEntryOf(framework: CellFramework): CellEntry | undefined {
  const key = `${framework}/${buildOf[framework]}`;
  if (!loading.has(key)) {
    if (loading.size === 0) performance.mark('first-cell-asked');
    const load = loadTheEntry(framework, buildOf[framework]);
    loading.set(key, load);
    load.then(
      (entry) => {
        loaded.set(framework, entry);
        listeners.forEach((listener) => listener());
      },
      (error: unknown) => console.error(`The cell entry of ${framework} did not load.`, error),
    );
  }
  return loaded.get(framework);
}

export function subscribeToCellEntries(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Switches every loaded framework to build 2 and resolves when the new entries are there. */
export async function newBuild() {
  const frameworks = [...loaded.keys()];
  await Promise.all(
    frameworks.map(async (framework) => {
      buildOf[framework] = 2;
      const key = `${framework}/2`;
      const load = loadTheEntry(framework, 2);
      loading.set(key, load);
      loaded.set(framework, await load);
    }),
  );
  listeners.forEach((listener) => listener());
}
