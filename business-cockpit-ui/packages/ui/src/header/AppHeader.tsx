import { AppBar, Box, Link, Toolbar, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import type { AppInformation } from '../api/generated/cockpit-gui-api';
import type { User } from '../api/generated/official-gui-api';
import { useTexts } from '../i18n/i18n';
import { AppMenu } from '../menu/AppMenu';
import { startPage } from '../screens';
import { HeaderParts } from './HeaderParts';
import { ListToggle } from './ListToggle';

// The one bar of the cockpit (`Q-HEADER`): the title as a link to the start page, the toggle of the
// lists, the buttons of the workflow modules, the user and the menu.
export function AppHeader({ appInformation, user }: { appInformation: AppInformation; user: User }) {
  const texts = useTexts();
  return (
    <AppBar position="static" component="header">
      <Toolbar sx={{ gap: 3 }}>
        <Link component={RouterLink} to={startPage} color="inherit" underline="none" variant="h6">
          {appInformation.titleLong}
        </Link>
        <ListToggle />
        <Box sx={{ flexGrow: 1 }} />
        <HeaderParts user={user} />
        <Typography component="span" aria-label={texts('header.userLoggedIn')}>
          {user.displayShort ?? user.id}
        </Typography>
        <AppMenu user={user} />
      </Toolbar>
    </AppBar>
  );
}
