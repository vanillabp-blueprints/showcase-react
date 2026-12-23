import { useState } from 'react';
import {
  Box,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  ListSubheader,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import { Link as RouterLink, useLocation } from 'react-router';
import type { User } from '../api/generated/official-gui-api';
import { logOut } from '../auth/logout';
import { languagesOffered, translate, useLanguage, useTexts, type TextKey } from '../i18n/i18n';
import { usePaths } from '../routes/useLocalisedAddress';
import { useAppInformation } from '../shell/appInformation';
import { NameWithRightsOverview } from '../rights/RightsOverview';
import { ThemeSwitch } from './ThemeSwitch';
import { UserBadge } from './UserBadge';

// The screens of the interview (`Q-SCREENS`), then the notification settings. Workflow modules add
// no entries, because the interview chose no pages of modules.
const entries: Array<{ label: TextKey; screen: 'myTasks' | 'allTasks' | 'cases' | 'notifications' }> = [
  { label: 'lists.myTasks', screen: 'myTasks' },
  { label: 'lists.allTasks', screen: 'allTasks' },
  { label: 'lists.cases', screen: 'cases' },
  { label: 'menu.notifications', screen: 'notifications' },
];

// The menu behind the burger icon. At its top it shows the user, below come the entries, then the
// language switch and the switch of the look, and the logout comes at the end.
export function AppMenu({ user }: { user: User }) {
  const texts = useTexts();
  const { language, chooseLanguage } = useLanguage();
  const languages = languagesOffered(useAppInformation());
  const { pathname } = useLocation();
  const paths = usePaths();
  const [isOpen, setOpen] = useState(false);
  const closeTheMenu = () => setOpen(false);

  return (
    <>
      <IconButton color="inherit" edge="end" aria-label={texts('header.openMenu')} onClick={() => setOpen(true)}>
        <MenuIcon />
      </IconButton>
      {/* The overview of the rights opens in a portal outside the drawer, and the focus may move into it. */}
      <Drawer anchor="right" open={isOpen} onClose={closeTheMenu} disableEnforceFocus>
        <Box component="nav" aria-label={texts('menu.title')} sx={{ width: 280 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, padding: 2 }}>
            <UserBadge user={user} />
            <NameWithRightsOverview user={user} />
          </Box>
          <Divider />
          <List>
            {entries.map(({ label, screen }) => (
              <ListItemButton key={screen} component={RouterLink} to={paths[screen]} selected={pathname === paths[screen]} onClick={closeTheMenu}>
                <ListItemText primary={texts(label)} />
              </ListItemButton>
            ))}
          </List>
          <Divider />
          <List subheader={<ListSubheader id="menu-languages">{texts('menu.languages')}</ListSubheader>}>
            <Box sx={{ paddingX: 2, paddingBottom: 1 }}>
              <ToggleButtonGroup
                exclusive
                size="small"
                value={language}
                aria-labelledby="menu-languages"
                onChange={(_event, chosen: string | null) => chosen && chooseLanguage(chosen)}
              >
                {languages.map((offered) => (
                  <ToggleButton key={offered} value={offered} lang={offered} sx={{ textTransform: 'none' }}>
                    {translate(offered, 'language.name')}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Box>
          </List>
          <ThemeSwitch />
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
