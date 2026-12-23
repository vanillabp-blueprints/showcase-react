import { ROW_HEIGHT } from '../listLimits';

// Rows drawn above and below the visible area, so a fast turn of the mouse wheel does not show the
// white background before React has drawn the next rows.
const rowsDrawnAroundTheVisibleArea = 3;

export interface PlaceOfTheList {
  scrollTop: number;
  heightOfTheArea: number;
  heightOfTheHeader: number;
  // The number of rows of the list.
  length: number;
}

export interface DrawnRange {
  isAnyRowDrawn: boolean;
  firstDrawnRow: number;
  lastDrawnRow: number;
  // The row after the last one, such as the notice of a capped list, shows only with the last row.
  drawsTheRowAfterTheLast: boolean;
}

// The rows to draw for a scroll position. All rows are equally high, so the position alone tells
// which rows are visible. The header sticks to the top and covers the first pixels of the area.
export function drawnRangeAt({ scrollTop, heightOfTheArea, heightOfTheHeader, length }: PlaceOfTheList): DrawnRange {
  const firstVisibleRow = Math.floor(scrollTop / ROW_HEIGHT);
  const lastVisibleRow = Math.floor((scrollTop + Math.max(0, heightOfTheArea - heightOfTheHeader) - 1) / ROW_HEIGHT);
  const firstDrawnRow = Math.max(0, Math.min(firstVisibleRow - rowsDrawnAroundTheVisibleArea, length - 1));
  const lastDrawnRow = Math.min(length - 1, lastVisibleRow + rowsDrawnAroundTheVisibleArea);
  const isAnyRowDrawn = length > 0 && heightOfTheArea > 0;
  return { isAnyRowDrawn, firstDrawnRow, lastDrawnRow, drawsTheRowAfterTheLast: isAnyRowDrawn && lastDrawnRow === length - 1 };
}

// The height of the area the rows scroll in: all rows, and the row after the last one if there is
// one. The scroll bar is sized from it.
export function heightOfAllRows(length: number, hasARowAfterTheLast: boolean) {
  return (length + (hasARowAfterTheLast ? 1 : 0)) * ROW_HEIGHT;
}
