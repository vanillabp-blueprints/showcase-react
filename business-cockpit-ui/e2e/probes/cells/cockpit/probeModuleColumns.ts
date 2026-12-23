// The module columns of the list, plus one column whose cells a module draws. The columns of the
// cockpit come unchanged from moduleColumns.ts.
import { useMemo } from 'react';
import type { ModuleHost } from '@acme/bc-module-host';
import type { Column } from '@acme/bc-module-kit';
import { useModuleColumns as useColumnsOfTheModules, type ModuleColumns } from '../../../../packages/ui/src/lists/moduleColumns';
import type { PageWindow } from '../../../../packages/ui/src/lists/window/pageWindow';
import { cellMode } from './probeState';

export { mergeByPath, type ModuleColumns } from '../../../../packages/ui/src/lists/moduleColumns';

export const pathOfTheDrawnColumn = 'probe.cell';

const drawnColumn: Column = {
  title: { en: 'Risk (drawn by the module)', de: 'Risiko (vom Modul gezeichnet)' },
  path: pathOfTheDrawnColumn,
  priority: 1,
  width: '14rem',
  show: true,
  sortable: false,
  filterable: false,
  resizeable: false,
} as Column;

export function useModuleColumns<Row extends { workflowModuleId: string }>(moduleHost: ModuleHost, pageWindow: PageWindow<Row> | undefined, listEntry: string): ModuleColumns {
  const columns = useColumnsOfTheModules(moduleHost, pageWindow, listEntry);
  return useMemo(() => (cellMode === 'none' ? columns : { ...columns, columns: [drawnColumn, ...columns.columns] }), [columns]);
}
