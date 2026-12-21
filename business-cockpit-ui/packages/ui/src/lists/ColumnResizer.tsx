// The width of a column the user dragged, kept as a user setting per list and path, so it holds in
// every browser of the user. The edge to drag sits at the right of the header of the column.
import { Box } from '@mui/material';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { columnWidthSetting, type ListOfSettings } from '../settings/settingKeys';
import { settings } from '../settings/settingsService';
import { useTexts } from '../i18n/i18n';

// A column never gets narrower than this, so its edge can still be grabbed.
const narrowestWidth = 40;
// How far one press of an arrow key moves the edge.
const stepOfAKey = 10;

export interface ColumnWidths {
  /** The width the user gave the column of this path, in pixels, or undefined. */
  widthOf(path: string): number | undefined;
  /** Keeps a new width at once, and writes it to the server when the user stops changing it. */
  resize(path: string, width: number): void;
}

/**
 * The widths the user gave the columns of one list. A width is read from the settings the first
 * time a column of its path shows, so a column a module brings later gets its width as well.
 */
export function useColumnWidths(list: ListOfSettings, pathsOfTheColumns: readonly string[]): ColumnWidths {
  const [widths, setWidths] = useState<ReadonlyMap<string, number>>(new Map());
  const pathsAsText = pathsOfTheColumns.join('\n');

  useEffect(() => {
    let isStillShown = true;
    // The settings service asks the server once per key, and answers every later read from memory.
    for (const path of pathsAsText.split('\n').filter(Boolean)) {
      settings.read<number>(columnWidthSetting(list, path)).then(
        (width) => {
          if (isStillShown && typeof width === 'number') {
            setWidths((before) => (before.has(path) ? before : new Map(before).set(path, width)));
          }
        },
        (error: unknown) => console.error(`The width of the column ${path} could not be read. The column keeps its own width.`, error),
      );
    }
    return () => {
      isStillShown = false;
    };
  }, [list, pathsAsText]);

  const resize = useCallback(
    (path: string, width: number) => {
      const roundedWidth = Math.max(narrowestWidth, Math.round(width));
      setWidths((before) => new Map(before).set(path, roundedWidth));
      settings.writeAfterAPause(columnWidthSetting(list, path), roundedWidth);
    },
    [list],
  );
  return useMemo(() => ({ widthOf: (path) => widths.get(path), resize }), [widths, resize]);
}

/**
 * The style of every cell of a column with a width. The width is that of the content, so the
 * padding of the cell does not count. A text in the cell reads the same width from
 * `--column-width` and cuts itself there, see `CellText`.
 */
export function styleOfAColumnWidth(width: string | number | undefined): CSSProperties | undefined {
  if (width === undefined || width === '') return undefined;
  const size = typeof width === 'number' ? `${width}px` : width;
  return { boxSizing: 'content-box', width: size, maxWidth: size, ['--column-width' as string]: size };
}

/** The width of the content of a cell, without its padding and border. */
function widthOfTheContent(cell: HTMLElement) {
  const look = getComputedStyle(cell);
  const around = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'] as const;
  return around.reduce((width, side) => width - parseFloat(look[side]), cell.getBoundingClientRect().width);
}

interface ColumnResizerProps {
  heading: string;
  resize: (width: number) => void;
}

// The right edge of the header of a column. Dragging it makes the column wider or narrower, and so
// do the arrow keys while it has the focus. It sits inside the header cell, which the sticky header
// already positions.
export function ColumnResizer({ heading, resize }: ColumnResizerProps) {
  const texts = useTexts();
  const drag = useRef<{ startX: number; startWidth: number }>(undefined);

  const headerCellOf = (edge: HTMLElement) => edge.closest('th')!;
  const startDragging = (event: PointerEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, startWidth: widthOfTheContent(headerCellOf(event.currentTarget)) };
  };
  const followThePointer = (event: PointerEvent<HTMLElement>) => {
    if (drag.current) {
      resize(drag.current.startWidth + event.clientX - drag.current.startX);
    }
  };
  const stopDragging = () => {
    drag.current = undefined;
  };
  const moveWithTheKeys = (event: KeyboardEvent<HTMLElement>) => {
    const step = { ArrowLeft: -stepOfAKey, ArrowRight: stepOfAKey }[event.key];
    if (step !== undefined) {
      event.preventDefault();
      resize(widthOfTheContent(headerCellOf(event.currentTarget)) + step);
    }
  };

  return (
    <Box
      role="separator"
      aria-orientation="vertical"
      aria-label={texts('columns.resize', { column: heading })}
      tabIndex={0}
      onPointerDown={startDragging}
      onPointerMove={followThePointer}
      onPointerUp={stopDragging}
      onPointerCancel={stopDragging}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={moveWithTheKeys}
      sx={{
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        width: 8,
        cursor: 'col-resize',
        touchAction: 'none',
        '&:hover, &:focus-visible': { borderRight: 2, borderColor: 'primary.main', outline: 'none' },
      }}
    />
  );
}
