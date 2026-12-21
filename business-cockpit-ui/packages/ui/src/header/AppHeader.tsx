import { AppBar, Box, Link, Toolbar, Typography } from '@mui/material';
import type { Ref } from 'react';
import { Link as RouterLink } from 'react-router';
import type { AppInformation } from '../api/generated/cockpit-gui-api';
import type { User } from '../api/generated/official-gui-api';
import { useTexts } from '../i18n/i18n';
import { lookOfTheHeader, type RowState } from '../lists/rowLook';
import { AppMenu } from '../menu/AppMenu';
import { startPage } from '../screens';
import { HeaderParts } from './HeaderParts';
import { ListToggle } from './ListToggle';

interface AppHeaderProps {
  appInformation: AppInformation;
  user: User;
  // The room for the actions of an open task, between the toggle and the buttons of the modules.
  taskHeaderPlace: Ref<HTMLDivElement>;
  // The state of the open task or case, which gives the header its look. None on other screens.
  stateOfTheOpenPage: RowState | undefined;
}

// The one bar of the cockpit (`Q-HEADER`): the title as a link to the start page, the toggle of the
// lists, the actions of an open task, the buttons of the workflow modules, the user and the menu.
export function AppHeader({ appInformation, user, taskHeaderPlace, stateOfTheOpenPage }: AppHeaderProps) {
  const texts = useTexts();
  return (
    <AppBar position="static" component="header" sx={lookOfTheHeader(stateOfTheOpenPage)}>
      <Toolbar sx={{ gap: 3 }}>
        <Link component={RouterLink} to={startPage} color="inherit" underline="none" variant="h6">
          {appInformation.titleLong}
        </Link>
        <ListToggle />
        <Box ref={taskHeaderPlace} data-task-header-place sx={{ flexGrow: 1, minWidth: 0, display: 'flex', alignItems: 'center' }} />
        <HeaderParts user={user} />
        <Typography component="span" aria-label={texts('header.userLoggedIn')}>
          {user.displayShort ?? user.id}
        </Typography>
        <AppMenu user={user} />
      </Toolbar>
    </AppBar>
  );
}
