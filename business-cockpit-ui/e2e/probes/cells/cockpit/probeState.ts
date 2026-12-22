// What the probe counts while the list runs. The test reads it as window.cellProbe.
import { newBuild, type CellFramework } from './cellRuntimes';

export type CellMode = 'none' | CellFramework | 'mixed';

const modes: CellMode[] = ['none', 'react', 'vue', 'angular', 'mixed'];
const chosen = globalThis.localStorage?.getItem('probe:cells') as CellMode | null;
export const cellMode: CellMode = chosen && modes.includes(chosen) ? chosen : 'none';

// In the mixed list, the rows of two simulated modules get Vue cells and the rows of the other two
// Angular cells, so both frameworks draw side by side in one list.
const mixedFrameworkOf: Record<string, CellFramework> = {
  'react-module': 'angular',
  'angular-module': 'angular',
  'vue-module': 'vue',
  'travel-module': 'vue',
};

export function frameworkOfTheRow(workflowModuleId: string): CellFramework | undefined {
  if (cellMode === 'none') return undefined;
  return cellMode === 'mixed' ? (mixedFrameworkOf[workflowModuleId] ?? 'vue') : cellMode;
}

const waitingToBeDrawn = new Set<HTMLElement>();

export const cellProbe = {
  mode: cellMode,
  mounts: 0,
  unmounts: 0,
  updates: 0,
  mostCellsAtOnce: 0,
  /** performance.now() of the last cell that showed its content. */
  lastDrawnAt: 0,
  get cellsNow() {
    return cellProbe.mounts - cellProbe.unmounts;
  },
  get waiting() {
    return waitingToBeDrawn.size;
  },
  newBuild,
};

export function noteTheMount(place: HTMLElement) {
  cellProbe.mounts++;
  cellProbe.mostCellsAtOnce = Math.max(cellProbe.mostCellsAtOnce, cellProbe.cellsNow);
  waitingToBeDrawn.add(place);
}

export function noteTheUnmount(place: HTMLElement) {
  cellProbe.unmounts++;
  waitingToBeDrawn.delete(place);
}

// A cell counts as drawn once the module put an element into its place. One loop per frame looks
// at the waiting cells; it costs nothing when none waits.
function lookForDrawnCells() {
  for (const place of waitingToBeDrawn) {
    if (place.firstElementChild) {
      waitingToBeDrawn.delete(place);
      cellProbe.lastDrawnAt = performance.now();
    }
  }
  requestAnimationFrame(lookForDrawnCells);
}

if (typeof window !== 'undefined' && cellMode !== 'none') {
  (window as unknown as { cellProbe: typeof cellProbe }).cellProbe = cellProbe;
  requestAnimationFrame(lookForDrawnCells);
}
