import { Paper, type Theme } from '@mui/material';
import type { ReactNode } from 'react';

const white = '#ffffff';

function isWhite(colour: string) {
  return ['#fff', '#ffffff', 'white', 'rgb(255, 255, 255)'].includes(colour.toLowerCase());
}

// A page that is not white shows through the list a little: white, partly transparent, and blurred
// where the browser can.
const frostedGlass = { backgroundColor: 'rgba(255, 255, 255, 0.85)', backdropFilter: 'blur(8px)' };

// The surface below every list. In the light look it is white, so the rows read well, and where the
// page behind it is not white, the surface is frosted glass instead. In the dark look a white list
// would glare and hide the light text, so the list takes the dark paper of the theme.
export function ListSurface({ children }: { children: ReactNode }) {
  const lookOfThePage = (theme: Theme) => {
    if (theme.palette.mode === 'dark') return { backgroundColor: theme.palette.background.paper };
    return isWhite(theme.palette.background.default) ? { backgroundColor: white } : frostedGlass;
  };
  return (
    <Paper
      variant="outlined"
      data-list-surface
      sx={[lookOfThePage, { overflow: 'hidden', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }]}
    >
      {children}
    </Paper>
  );
}
