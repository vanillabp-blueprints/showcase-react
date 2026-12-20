import { useEffect, useState } from 'react';
import { Box, CircularProgress } from '@mui/material';
import { LoginApi } from '../api/clients';
import type { AppInformation } from '../api/generated/cockpit-gui-api';
import type { User } from '../api/generated/official-gui-api';
import { loadTheUserOrGoToTheLogin } from '../auth/currentUser';
import { AppHeader } from '../header/AppHeader';
import { useTexts } from '../i18n/i18n';
import { ScreenRoutes } from '../routes';

const loginApi = new LoginApi();

// The frame of the cockpit. It waits for the information about the application and for the user
// who is logged in before it shows anything else.
export function App() {
  const texts = useTexts();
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
        <CircularProgress aria-label={texts('app.loading')} />
      </Box>
    );
  }
  return (
    <>
      <AppHeader appInformation={appInformation} user={user} />
      <ScreenRoutes />
    </>
  );
}
