import { useEffect, useState } from 'react';
import { AppBar, Box, CircularProgress, Toolbar, Typography } from '@mui/material';
import { LoginApi } from '../api/clients';
import type { AppInformation } from '../api/generated/cockpit-gui-api';
import type { User } from '../api/generated/official-gui-api';
import { loadTheUserOrGoToTheLogin } from '../auth/currentUser';

const loginApi = new LoginApi();

// The frame of the cockpit. It shows the title of the application that the server names, and it
// waits for the user who is logged in before it shows anything else.
export function App() {
  const [appInformation, setAppInformation] = useState<AppInformation>();
  const [user, setUser] = useState<User>();

  useEffect(() => {
    loginApi.appInformation().then((information) => {
      setAppInformation(information);
      document.title = information.titleShort;
    });
    loadTheUserOrGoToTheLogin().then(setUser);
  }, []);

  if (!appInformation || !user) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
        <CircularProgress aria-label="Loading" />
      </Box>
    );
  }
  return (
    <AppBar position="static" component="header">
      <Toolbar>
        <Typography variant="h6" component="span" sx={{ flexGrow: 1 }}>
          {appInformation.titleLong}
        </Typography>
        <Typography component="span" aria-label="User logged in" title={user.display ?? user.id}>
          {user.displayShort ?? user.id}
        </Typography>
      </Toolbar>
    </AppBar>
  );
}
