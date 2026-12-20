import { useState } from 'react';
import { Box, Divider, Drawer, IconButton, List, ListItemButton, ListItemText, Tooltip, Typography } from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import type { User } from '../api/generated/official-gui-api';
import { groupIdsOf } from '../auth/currentUser';
import { logOut } from '../auth/logout';
import { useTexts } from '../i18n/i18n';
import { UserBadge } from './UserBadge';

// The menu behind the burger icon. At its top it shows the user, below come the entries, and the
// logout comes at the end.
export function AppMenu({ user }: { user: User }) {
  const texts = useTexts();
  const [isOpen, setOpen] = useState(false);
  const groups = groupIdsOf(user).join(', ') || texts('menu.noGroups');

  return (
    <>
      <IconButton color="inherit" edge="end" aria-label={texts('header.openMenu')} onClick={() => setOpen(true)}>
        <MenuIcon />
      </IconButton>
      <Drawer anchor="right" open={isOpen} onClose={() => setOpen(false)}>
        <Box component="nav" aria-label={texts('menu.title')} sx={{ width: 280 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, padding: 2 }}>
            <UserBadge user={user} />
            <Tooltip title={texts('menu.groups', { groups })}>
              <Typography>{user.displayShort ?? user.id}</Typography>
            </Tooltip>
          </Box>
          <Divider />
          <List>
            <ListItemButton onClick={logOut}>
              <ListItemText primary={texts('menu.logout')} />
            </ListItemButton>
          </List>
        </Box>
      </Drawer>
    </>
  );
}
