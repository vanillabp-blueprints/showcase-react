import { TableCell, TableRow, Tooltip, alpha } from '@mui/material';
import type { ReactElement } from 'react';
import { useFormats, useTexts } from '../../i18n/i18n';
import { MAX_LIST_ENTRIES, ROW_HEIGHT } from '../listLimits';

// The text that says a list is capped, with the limit in the form of the language.
export function useCapNoticeText() {
  const texts = useTexts();
  const formats = useFormats();
  return texts('lists.capNotice', { limit: formats.number(MAX_LIST_ENTRIES) });
}

// The row after the last entry of a capped list. It spans all columns and is no entry: it has no
// id, cannot be selected, and a click on it opens nothing.
export function CapNoticeRow({ columns }: { columns: number }) {
  const notice = useCapNoticeText();
  return (
    <TableRow data-cap-notice sx={{ height: ROW_HEIGHT }}>
      <TableCell
        colSpan={columns}
        sx={(theme) => ({
          backgroundColor: alpha(theme.palette.info.main, 0.12),
          color: theme.palette.info.dark,
          fontStyle: 'italic',
        })}
      >
        {notice}
      </TableCell>
    </TableRow>
  );
}

// A count above the limit of a list shows on mouse-over that the list lists only the first entries.
export function CountWithCapNotice({ count, children }: { count?: number; children: ReactElement }) {
  const notice = useCapNoticeText();
  if (count === undefined || count <= MAX_LIST_ENTRIES) {
    return children;
  }
  return (
    <Tooltip title={notice} describeChild>
      {children}
    </Tooltip>
  );
}
