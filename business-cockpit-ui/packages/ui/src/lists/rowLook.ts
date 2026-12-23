import { alpha, type SxProps, type Theme } from '@mui/material/styles';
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

// The opacity of lighter text, the same as that of secondary text in the light look.
const lighterTextOpacity = 0.6;

// The application header has the look of the state of the open task or case, the same as its row:
// grey for an ended one, lighter text for a suspended one. The header shows no title, so nothing in
// it is struck through. On the coloured bar of the header, lighter text is the text colour of the
// bar, only partly opaque, so it stays readable on the colour of the bar.
export function lookOfTheHeader(state: RowState | undefined): SxProps<Theme> {
  if (state === 'completed' || state === 'cancelled') {
    return { backgroundColor: rowColours.ended, color: 'text.primary' };
  }
  if (state === 'suspended') {
    return { color: (theme) => alpha(theme.palette.primary.contrastText, lighterTextOpacity) };
  }
  return {};
}
