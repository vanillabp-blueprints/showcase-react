import { Box, Table, TableBody, TableCell, TableHead, TableRow, type SxProps, type Theme } from '@mui/material';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type UIEvent } from 'react';
import { ROW_HEIGHT } from '../listLimits';

// Rows drawn above and below the visible area, so a fast turn of the mouse wheel does not show the
// white background before React has drawn the next rows.
const rowsDrawnAroundTheVisibleArea = 3;

// The height of the header before it is measured.
const expectedHeightOfTheHeader = 37;

interface VirtualRowsProps {
  // The number of rows of the list.
  length: number;
  head: ReactNode;
  // Draws the row at this index: its data, or a placeholder while its page loads.
  drawRow: (index: number) => ReactNode;
  // Tells the list which rows are drawn now, after each scroll and each change of the height.
  drawnRangeChanged: (firstRow: number, lastRow: number) => void;
  // A row of its own after the last row, for example the notice of a capped list.
  rowAfterTheLast?: ReactNode;
  'aria-label': string;
  // The pages of the window, written into an attribute, so a test can read what the list holds.
  pagesInTheWindow: readonly number[];
  sx?: SxProps<Theme>;
}

function useHeightOf(element: HTMLElement | null, expectedHeight: number) {
  const [height, setHeight] = useState(expectedHeight);
  useLayoutEffect(() => {
    if (!element) {
      return;
    }
    setHeight(element.getBoundingClientRect().height);
    const observer = new ResizeObserver(() => setHeight(element.getBoundingClientRect().height));
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return height;
}

// A list that scrolls virtually: only the rows near the visible area exist in the page. All rows
// are equally high, so the scroll bar is sized from the number of rows, and a row is found from the
// scroll position alone.
//
// The table moves down to its first drawn row inside an area as high as all rows together. Its
// header sticks to the top of the scroll area, and it scrolls sideways with the rows.
//
// The room for both scroll bars is always reserved, whether the list scrolls or not. Otherwise a
// scroll bar that appears while the rows load makes the list narrower or lower, and the list draws
// itself again.
export function VirtualRows({
  length,
  head,
  drawRow,
  drawnRangeChanged,
  rowAfterTheLast,
  'aria-label': ariaLabel,
  pagesInTheWindow,
  sx,
}: VirtualRowsProps) {
  const [scrollArea, setScrollArea] = useState<HTMLDivElement | null>(null);
  const [header, setHeader] = useState<HTMLTableSectionElement | null>(null);
  const heightOfTheArea = useHeightOf(scrollArea, 0);
  const heightOfTheHeader = useHeightOf(header, expectedHeightOfTheHeader);
  const [scrollTop, setScrollTop] = useState(0);
  const nextFrame = useRef<number>(undefined);

  // One new drawing per frame of the screen, however many scroll events come.
  const followTheScrolling = (event: UIEvent<HTMLDivElement>) => {
    const area = event.currentTarget;
    if (nextFrame.current === undefined) {
      nextFrame.current = requestAnimationFrame(() => {
        nextFrame.current = undefined;
        setScrollTop(area.scrollTop);
      });
    }
  };
  useEffect(() => () => cancelAnimationFrame(nextFrame.current ?? 0), []);

  const firstVisibleRow = Math.floor(scrollTop / ROW_HEIGHT);
  const lastVisibleRow = Math.floor((scrollTop + Math.max(0, heightOfTheArea - heightOfTheHeader) - 1) / ROW_HEIGHT);
  const firstDrawnRow = Math.max(0, Math.min(firstVisibleRow - rowsDrawnAroundTheVisibleArea, length - 1));
  const lastDrawnRow = Math.min(length - 1, lastVisibleRow + rowsDrawnAroundTheVisibleArea);
  const isAnyRowDrawn = length > 0 && heightOfTheArea > 0;

  const reportTheDrawnRange = useRef(drawnRangeChanged);
  reportTheDrawnRange.current = drawnRangeChanged;
  useEffect(() => {
    if (isAnyRowDrawn) {
      reportTheDrawnRange.current(firstDrawnRow, lastDrawnRow);
    }
  }, [isAnyRowDrawn, firstDrawnRow, lastDrawnRow]);

  const drawnRows: ReactNode[] = [];
  if (isAnyRowDrawn) {
    for (let index = firstDrawnRow; index <= lastDrawnRow; index += 1) {
      drawnRows.push(drawRow(index));
    }
  }
  const heightOfAllRows = (length + (rowAfterTheLast ? 1 : 0)) * ROW_HEIGHT;

  return (
    <Box
      ref={setScrollArea}
      data-list-grid
      data-pages-in-window={pagesInTheWindow.join(',')}
      onScroll={followTheScrolling}
      sx={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'scroll', scrollbarGutter: 'stable', position: 'relative' }}
    >
      <Box sx={{ position: 'relative', height: heightOfTheHeader + heightOfAllRows }}>
        <Table
          size="small"
          stickyHeader
          aria-label={ariaLabel}
          aria-rowcount={length + 1}
          sx={[
            {
              position: 'absolute',
              top: (isAnyRowDrawn ? firstDrawnRow : 0) * ROW_HEIGHT,
              left: 0,
              minWidth: '100%',
              '& th, & td': { whiteSpace: 'nowrap' },
              '& tbody tr': { height: ROW_HEIGHT },
              '& tbody td': { paddingTop: 0, paddingBottom: 0 },
            },
            ...(Array.isArray(sx) ? sx : [sx]),
          ]}
        >
          <TableHead ref={setHeader}>{head}</TableHead>
          <TableBody>
            {drawnRows}
            {isAnyRowDrawn && lastDrawnRow === length - 1 && rowAfterTheLast}
          </TableBody>
        </Table>
      </Box>
    </Box>
  );
}

// The row shown instead of data that has not arrived yet: a grey bar, and no other component.
export function PlaceholderRow({ index, columns }: { index: number; columns: number }) {
  return (
    <TableRow data-placeholder aria-rowindex={index + 2}>
      <TableCell colSpan={columns}>
        <Box sx={{ height: 12, borderRadius: 1, backgroundColor: 'action.hover' }} />
      </TableCell>
    </TableRow>
  );
}
