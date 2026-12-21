import { AppBar, Box, Link, Toolbar, Typography } from '@mui/material';
import type { Ref } from 'react';
import { Link as RouterLink } from 'react-router';
import type { AppInformation } from '../api/generated/cockpit-gui-api';
import type { User } from '../api/generated/official-gui-api';
import { useTexts } from '../i18n/i18n';
import { lookOfTheHeader, type RowState } from '../lists/rowLook';
import { AppMenu } from '../menu/AppMenu';
import { usePaths, useScreenOfTheAddress } from '../routes/useLocalisedAddress';
import { BackToListButton } from './BackToListButton';
import { HeaderParts } from './HeaderParts';
import { ListToggle } from './ListToggle';

interface AppHeaderProps {
  appInformation: AppInformation;
  user: User;
  // The room for the actions of an open task or case, between the toggle and the buttons of the modules.
  pageHeaderPlace: Ref<HTMLDivElement>;
  // The state of the open task or case, which gives the header its look. None on other screens.
  stateOfTheOpenPage: RowState | undefined;
}

// The one bar of the cockpit (`Q-HEADER`): the title as a link to the start page, the toggle of the
// lists, the actions of an open task or case, the buttons of the workflow modules, the user and the menu.
export function AppHeader({ appInformation, user, pageHeaderPlace, stateOfTheOpenPage }: AppHeaderProps) {
  const texts = useTexts();
  // With `Q-OWN-WINDOW` every page of a task is the task tab. It has no toggle of the lists and no
  // buttons of the modules, which belong to the main window only (`Q-EXTENSION-POINTS`). The red
  // button back to the list stands in place of the menu.
  const isTheTaskTab = useScreenOfTheAddress()?.screen === 'task';
  // Without a dashboard the start page is the list of the user's own tasks.
  const startPage = usePaths().myTasks;
  return (
    <AppBar position="static" component="header" sx={lookOfTheHeader(stateOfTheOpenPage)}>
      <Toolbar sx={{ gap: 3 }}>
        <Link component={RouterLink} to={startPage} color="inherit" underline="none" variant="h6">
          {appInformation.titleLong}
        </Link>
        {!isTheTaskTab && <ListToggle />}
        <Box ref={pageHeaderPlace} data-page-header-place sx={{ flexGrow: 1, minWidth: 0, display: 'flex', alignItems: 'center' }} />
        {!isTheTaskTab && <HeaderParts user={user} />}
        <Typography component="span" aria-label={texts('header.userLoggedIn')}>
          {user.displayShort ?? user.id}
        </Typography>
        {isTheTaskTab ? <BackToListButton /> : <AppMenu user={user} />}
      </Toolbar>
    </AppBar>
  );
}
