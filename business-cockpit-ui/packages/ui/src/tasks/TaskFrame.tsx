import type { SxProps, Theme } from '@mui/material';
import { alpha } from '@mui/material/styles';

// The frame of the areas of a page of a user task or a case (`Q-TASK-PAGE-AREAS`). The module host
// puts one `section` per area into the container, and this frame lays them out: `body` is the main
// area, `information` the top of a column on the right, and `actions` the bottom of that column.
// The page fills the visible height and does not scroll itself. Each area scrolls on its own, so
// the application header stays in place, and the actions stay in sight below a long form. The area
// `all` gets the whole room, with no column.
//
// Each area is a grid of one cell, and the web component and the layer of the barrier share it. So
// the layer is as high as the whole content, at least as high as the area, and scrolls with it.
export const frameOfThePageAreas: SxProps<Theme> = {
  flex: 1,
  minHeight: 0,
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) minmax(240px, 30%)',
  gridTemplateRows: 'minmax(0, 1fr) auto',
  gridTemplateAreas: '"body information" "body actions"',
  gap: 2,
  '& > section[data-bc-area]': {
    minWidth: 0,
    minHeight: 0,
    overflow: 'auto',
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gridTemplateRows: 'minmax(max-content, 1fr)',
  },
  '& > section[data-bc-area] > *': { gridArea: '1 / 1' },
  // Half transparent, so the user reads the task before taking it.
  '& > section[data-bc-area] > [data-bc-barrier]': { backgroundColor: (theme) => alpha(theme.palette.text.primary, 0.12), cursor: 'not-allowed' },
  '& > section[data-bc-area="body"]': { gridArea: 'body' },
  '& > section[data-bc-area="information"]': { gridArea: 'information' },
  // The actions take the height they need, but never more than half of the page.
  '& > section[data-bc-area="actions"]': { gridArea: 'actions', maxHeight: '50vh' },
  '& > section[data-bc-area="all"]': { gridColumn: '1 / -1', gridRow: '1 / -1' },
};

// The page of a user task or a case fills the room below the application header, and only its areas
// scroll.
export const pageThatFillsTheRoom: SxProps = { padding: 2, flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' };
