import { useEffect, useState } from 'react';
import { AppBar, Box, CircularProgress, Toolbar, Typography } from '@mui/material';
import { LoginApi } from '../api/clients';
import type { AppInformation } from '../api/generated/cockpit-gui-api';

const loginApi = new LoginApi();

// The frame of the cockpit. It shows the title of the application that the server names.
export function App() {
  const [appInformation, setAppInformation] = useState<AppInformation>();

  useEffect(() => {
    loginApi.appInformation().then((information) => {
      setAppInformation(information);
      document.title = information.titleShort;
    });
  }, []);

  if (!appInformation) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
        <CircularProgress aria-label="Loading" />
      </Box>
    );
  }
  return (
    <AppBar position="static" component="header">
      <Toolbar>
        <Typography variant="h6" component="span">
          {appInformation.titleLong}
        </Typography>
      </Toolbar>
    </AppBar>
  );
}
