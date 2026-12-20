import { useEffect, useState } from 'react';
import { Box, CircularProgress } from '@mui/material';
import { LoginApi } from '../api/clients';
import type { AppInformation } from '../api/generated/cockpit-gui-api';
import type { User } from '../api/generated/official-gui-api';
import { loadTheUserOrGoToTheLogin } from '../auth/currentUser';
import { AppHeader } from '../header/AppHeader';
import { languagesOffered, useLanguage, useTexts } from '../i18n/i18n';
import { ScreenRoutes } from '../routes';
import { AppInformationContext } from './appInformation';
import { CurrentUserContext } from './currentUser';

const loginApi = new LoginApi();

// The frame of the cockpit. It waits for the information about the application and for the user
// who is logged in before it shows anything else. Each screen sets the title of the browser tab.
export function App() {
  const texts = useTexts();
  const [appInformation, setAppInformation] = useState<AppInformation>();
  const [user, setUser] = useState<User>();
  const [isLanguageKnown, setLanguageKnown] = useState(false);
  const { takeTheStoredLanguage } = useLanguage();

  useEffect(() => {
    loginApi.appInformation().then(setAppInformation);
    loadTheUserOrGoToTheLogin().then(setUser);
  }, []);

  // The settings belong to the user, so they are read once the user is known. The screens wait
  // for the language, so they do not show the default language for a moment first.
  useEffect(() => {
    if (appInformation && user) {
      takeTheStoredLanguage(languagesOffered(appInformation))
        .catch((error: unknown) => console.error('The language of the user could not be read, so the default language is used.', error))
        .finally(() => setLanguageKnown(true));
    }
  }, [appInformation, user, takeTheStoredLanguage]);

  if (!appInformation || !user || !isLanguageKnown) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
        <CircularProgress aria-label={texts('app.loading')} />
      </Box>
    );
  }
  return (
    <AppInformationContext.Provider value={appInformation}>
      <CurrentUserContext.Provider value={user}>
        {/* The frame fills the window. A list keeps its header and its footer in sight and scrolls
            only its rows; any other screen scrolls as a whole below the header. */}
        <Box sx={{ display: 'flex', flexDirection: 'column', height: '100dvh' }}>
          <AppHeader appInformation={appInformation} user={user} />
          <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
            <ScreenRoutes />
          </Box>
        </Box>
      </CurrentUserContext.Provider>
    </AppInformationContext.Provider>
  );
}
