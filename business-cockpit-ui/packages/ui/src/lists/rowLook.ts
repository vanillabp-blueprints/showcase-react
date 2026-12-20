import type { EndReason } from '../api/generated/official-gui-api';
import { rowColours } from './rowColours';

export type RowState = 'active' | 'completed' | 'cancelled' | 'suspended';

interface FieldsOfTheState {
  endedAt?: string;
  endReason?: EndReason;
  suspendedAt?: string;
}

// `endedAt` decides first: a row that ended is completed or cancelled, as `endReason` says. A task
// cancelled while it was suspended keeps `suspendedAt`, but it is cancelled. Only a row without an
// end and with `suspendedAt` is suspended.
export function stateOf({ endedAt, endReason, suspendedAt }: FieldsOfTheState): RowState {
  if (endedAt) {
    return endReason === 'CANCELLED' ? 'cancelled' : 'completed';
  }
  return suspendedAt ? 'suspended' : 'active';
}

// How a row looks in its state (`Q-STATE-MARKERS` is `none`): an ended row has a grey background,
// a suspended row lighter text, and an unread row is bold as a whole.
export function lookOfTheRow(state: RowState, isUnread: boolean) {
  return {
    backgroundColor: state === 'completed' || state === 'cancelled' ? rowColours.ended : undefined,
    '& > td': {
      color: state === 'suspended' ? rowColours.suspendedText : undefined,
      fontWeight: isUnread ? 'bold' : undefined,
    },
  };
}

// Only the title of a cancelled row is struck through, not the other cells. The title of a
// suspended row takes the lighter text of its row instead of the colour of a link.
export function lookOfTheTitle(state: RowState) {
  return {
    textDecorationLine: state === 'cancelled' ? 'line-through' : undefined,
    color: state === 'suspended' ? 'inherit' : undefined,
  };
}
