// The cell of a module column. The column of the probe is drawn by a module: the cockpit gives the
// cell a shadow root and calls mount, update and unmount of the module's cell entry. Every other
// column goes to the cell of the cockpit, unchanged.
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import type { Column } from '@acme/bc-module-kit';
import { ModuleCell as CellOfTheCockpit } from '../../../../packages/ui/src/lists/cells/ModuleCell';
import { useLanguage } from '../../../../packages/ui/src/i18n/i18n';
import { cellEntryOf, subscribeToCellEntries, type CellFramework, type CellProps } from './cellRuntimes';
import { pathOfTheDrawnColumn } from './probeModuleColumns';
import { frameworkOfTheRow, noteTheMount, noteTheUnmount } from './probeState';

export { valueAtThePath } from '../../../../packages/ui/src/lists/cells/ModuleCell';

interface ModuleCellProps {
  column: Column;
  row: { workflowModuleId: string };
  hasItsModuleFailed: boolean;
}

function CellDrawnByAModule({ framework, row }: { framework: CellFramework; row: CellProps['row'] }) {
  const { language } = useLanguage();
  const entry = useSyncExternalStore(subscribeToCellEntries, () => cellEntryOf(framework));
  const host = useRef<HTMLSpanElement>(null);
  const drawn = useRef<{ handle: unknown; entry: NonNullable<typeof entry> }>(undefined);
  const props = useRef<CellProps>({ row, language });
  props.current = { row, language };

  useLayoutEffect(() => {
    if (!entry || !host.current) return undefined;
    const shadowRoot = host.current.shadowRoot ?? host.current.attachShadow({ mode: 'open' });
    const place = document.createElement('span');
    shadowRoot.replaceChildren(place);
    noteTheMount(place);
    const handle = entry.mount(place, props.current);
    drawn.current = { handle, entry };
    return () => {
      entry.unmount(handle);
      noteTheUnmount(place);
      shadowRoot.replaceChildren();
      drawn.current = undefined;
    };
  }, [entry]);

  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (drawn.current) {
      drawn.current.entry.update(drawn.current.handle, { row, language });
    }
  }, [row, language]);

  return <span ref={host} data-probe-cell={framework} style={{ display: 'inline-block', minWidth: '12rem', height: '20px' }} />;
}

export function ModuleCell(props: ModuleCellProps) {
  const framework = props.column.path === pathOfTheDrawnColumn ? frameworkOfTheRow(props.row.workflowModuleId) : undefined;
  if (framework && !props.hasItsModuleFailed) {
    return <CellDrawnByAModule framework={framework} row={props.row as CellProps['row']} />;
  }
  return <CellOfTheCockpit {...props} />;
}
