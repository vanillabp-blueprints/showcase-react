import { rowColours } from './rowColours';

// The marker of a row in a live list (`Q-LIVE-MODE` is `live`). It says what happened to the row
// since the user started to look at the list, at its start timestamp. The markers stay until the
// user acknowledges them, so a user who comes back to the screen sees what happened.
export type RowMarker = 'INITIAL' | 'NEW' | 'UPDATED' | 'ENDED' | 'REMOVED_FROM_LIST';

// What the window knows about the changes since the start timestamp.
export interface ChangesSinceTheStart {
  startedAt?: string;
  // The rows somebody else changed. A row the user only changed alone is not marked.
  changedByOthers: ReadonlySet<string>;
  // The rows the server no longer returns. They stay in place until the user acknowledges.
  removed: ReadonlySet<string>;
}

interface FieldsOfTheMarker {
  id: string;
  createdAt?: string;
  endedAt?: string;
}

// Timestamps of the GUI API are ISO texts in UTC, so comparing them as dates is safe.
const isAfter = (timestamp: string | undefined, startedAt: string) => timestamp !== undefined && Date.parse(timestamp) > Date.parse(startedAt);

export function markerOf(row: FieldsOfTheMarker, { startedAt, changedByOthers, removed }: ChangesSinceTheStart): RowMarker {
  if (removed.has(row.id)) return 'REMOVED_FROM_LIST';
  if (startedAt === undefined) return 'INITIAL';
  if (isAfter(row.endedAt, startedAt)) return 'ENDED';
  if (isAfter(row.createdAt, startedAt)) return 'NEW';
  if (changedByOthers.has(row.id)) return 'UPDATED';
  return 'INITIAL';
}

// The background of a marked row. An ended row has the look of its end instead, from its state.
export function backgroundOfTheMarker(marker: RowMarker): string | undefined {
  switch (marker) {
    case 'NEW':
      return rowColours.new;
    case 'UPDATED':
      return rowColours.changed;
    case 'REMOVED_FROM_LIST':
      return rowColours.removed;
    default:
      return undefined;
  }
}
