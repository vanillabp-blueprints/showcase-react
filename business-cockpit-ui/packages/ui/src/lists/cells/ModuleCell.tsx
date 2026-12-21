import { Box, Tooltip } from '@mui/material';
import type { Column } from '@acme/bc-module-kit';
import { useTexts } from '../../i18n/i18n';
import { ValueCell } from './ValueCell';

/** The value at the path of a column, with dots as separators, for example `details.customer.name`. */
export function valueAtThePath(row: object, path: string): unknown {
  return path.split('.').reduce<unknown>((value, key) => (value !== null && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined), row);
}

interface ModuleCellProps {
  column: Column;
  row: { workflowModuleId: string };
  /** The list part of the row's module did not load. */
  hasItsModuleFailed: boolean;
}

// A cell of a column a workflow module brings. A row whose module did not load still shows, with a
// note in the cells its module would have filled.
export function ModuleCell({ column, row, hasItsModuleFailed }: ModuleCellProps) {
  const texts = useTexts();
  if (hasItsModuleFailed) {
    return (
      <Tooltip title={texts('cells.moduleNotLoadedHint', { module: row.workflowModuleId })}>
        <Box component="span" data-module-not-loaded sx={{ color: 'text.secondary', fontStyle: 'italic' }}>
          {texts('cells.moduleNotLoaded')}
        </Box>
      </Tooltip>
    );
  }
  const value = valueAtThePath(row, column.path);
  switch (column.type ?? 'value') {
    case 'value':
      return <ValueCell value={value} />;
    default:
      // The other types of a column get their own cells.
      return null;
  }
}
