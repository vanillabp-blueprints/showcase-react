import type { SxProps } from '@mui/material';

// The frame of the areas of a page of a user task or a case (`Q-TASK-PAGE-AREAS`). The module host
// puts one `section` per area into the container, and this frame lays them out: `body` is the main
// area, `information` the top of a column on the right, and `actions` the bottom of that column.
// The page fills the visible height and does not scroll itself. Each area scrolls on its own, so
// the application header stays in place, and the actions stay in sight below a long form. The area
// `all` gets the whole room, with no column.
export const frameOfThePageAreas: SxProps = {
  flex: 1,
  minHeight: 0,
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) minmax(240px, 30%)',
  gridTemplateRows: 'minmax(0, 1fr) auto',
  gridTemplateAreas: '"body information" "body actions"',
  gap: 2,
  '& > section[data-bc-area]': { minWidth: 0, minHeight: 0, overflow: 'auto' },
  '& > section[data-bc-area="body"]': { gridArea: 'body' },
  '& > section[data-bc-area="information"]': { gridArea: 'information' },
  // The actions take the height they need, but never more than half of the page.
  '& > section[data-bc-area="actions"]': { gridArea: 'actions', maxHeight: '50vh' },
  '& > section[data-bc-area="all"]': { gridColumn: '1 / -1', gridRow: '1 / -1' },
};

// The page of a user task or a case fills the room below the application header, and only its areas
// scroll.
export const pageThatFillsTheRoom: SxProps = { padding: 2, flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' };
