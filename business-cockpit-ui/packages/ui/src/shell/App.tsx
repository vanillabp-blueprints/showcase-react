import { useEffect, useMemo, useState } from 'react';
import { Box, CircularProgress } from '@mui/material';
import { LoginApi } from '../api/clients';
import type { AppInformation } from '../api/generated/cockpit-gui-api';
import type { User } from '../api/generated/official-gui-api';
import { loadTheUserOrGoToTheLogin } from '../auth/currentUser';
import { AppHeader } from '../header/AppHeader';
import { TellTheStateOfTheOpenPageContext } from '../header/stateOfTheOpenPage';
import { PageHeaderPlaceContext } from '../header/pageHeaderPlace';
import type { RowState } from '../lists/rowLook';
import { createTheModuleHost, ModuleHostContext } from '../modules/moduleHost';
import { ModuleDialogs } from '../modules/ModuleDialogs';
import { languagesOffered, useLanguage, useTexts } from '../i18n/i18n';
import { ScreenRoutes } from '../routes';
import { useThemeChoice } from '../theme/ThemeChoice';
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
  const { language, takeTheStoredLanguage } = useLanguage();
  const { takeTheStoredTheme } = useThemeChoice();
  const [pageHeaderPlace, setPageHeaderPlace] = useState<HTMLDivElement | null>(null);
  const [stateOfTheOpenPage, setStateOfTheOpenPage] = useState<RowState>();

  useEffect(() => {
    loginApi.appInformation().then(setAppInformation);
    loadTheUserOrGoToTheLogin().then(setUser);
  }, []);

  // The settings belong to the user, so they are read once the user is known. The screens wait
  // for the language, so they do not show the default language for a moment first. Until the
  // stored look is read, the page follows the setting of the operating system.
  useEffect(() => {
    if (appInformation && user) {
      takeTheStoredLanguage(languagesOffered(appInformation))
        .catch((error: unknown) => console.error('The language of the user could not be read, so the default language is used.', error))
        .finally(() => setLanguageKnown(true));
      takeTheStoredTheme()
        .catch((error: unknown) => console.error('The look the user chose could not be read, so the cockpit follows the system.', error));
    }
  }, [appInformation, user, takeTheStoredLanguage, takeTheStoredTheme]);

  // One module host for the whole session of the user. It starts with the language the user works
  // in. A later change of the language must not create a new host, so the language is left out of
  // the dependencies.
  const moduleHost = useMemo(
    () => (user && isLanguageKnown ? createTheModuleHost(user, language) : undefined),
    [user, isLanguageKnown],
  );

  // Every part of a module on the page gets a new language at once, and every later part starts with it.
  useEffect(() => {
    moduleHost?.changeTheHostProperties({ language });
  }, [moduleHost, language]);

  if (!appInformation || !user || !isLanguageKnown || !moduleHost) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
        <CircularProgress aria-label={texts('app.loading')} />
      </Box>
    );
  }
  return (
    <AppInformationContext.Provider value={appInformation}>
      <CurrentUserContext.Provider value={user}>
        <ModuleHostContext.Provider value={moduleHost}>
          <PageHeaderPlaceContext.Provider value={pageHeaderPlace}>
            <TellTheStateOfTheOpenPageContext.Provider value={setStateOfTheOpenPage}>
              {/* The frame fills the window. A list keeps its header and its footer in sight and scrolls
                  only its rows; any other screen scrolls as a whole below the header. */}
              <Box sx={{ display: 'flex', flexDirection: 'column', height: '100dvh' }}>
                <AppHeader appInformation={appInformation} user={user} pageHeaderPlace={setPageHeaderPlace} stateOfTheOpenPage={stateOfTheOpenPage} />
                <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
                  <ScreenRoutes />
                </Box>
              </Box>
              <ModuleDialogs />
            </TellTheStateOfTheOpenPageContext.Provider>
          </PageHeaderPlaceContext.Provider>
        </ModuleHostContext.Provider>
      </CurrentUserContext.Provider>
    </AppInformationContext.Provider>
  );
}
