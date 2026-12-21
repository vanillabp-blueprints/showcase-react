import { useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useLanguage } from '../i18n/i18n';
import { pathInTheLanguage, pathsIn, screenOfThePath, type PathsOfTheScreens, type ScreenOfAnAddress } from './paths';

/** The paths of the screens in the language the user works in, for every link the user interface draws. */
export function usePaths(): PathsOfTheScreens {
  const { language } = useLanguage();
  return useMemo(() => pathsIn(language), [language]);
}

/** The screen the address shows, in whatever language its path is written. */
export function useScreenOfTheAddress(): ScreenOfAnAddress | undefined {
  const { pathname } = useLocation();
  return useMemo(() => screenOfThePath(pathname), [pathname]);
}

// Keeps the address in the language of the viewer. A path of another language, from a link a
// colleague sent, opens its screen and is then replaced by the path of the viewer's language. A
// switch of the language replaces the address the same way. Replacing adds no entry to the history,
// so the back button never leads to the foreign path. The query and the fragment stay.
export function useLocalisedAddress() {
  const { language } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const pathOfTheViewer = pathInTheLanguage(location.pathname, language);
    if (pathOfTheViewer !== location.pathname) {
      void navigate({ pathname: pathOfTheViewer, search: location.search, hash: location.hash }, { replace: true, state: location.state });
    }
  }, [language, location, navigate]);
}
