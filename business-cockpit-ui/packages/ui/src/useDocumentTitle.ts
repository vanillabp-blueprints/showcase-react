import { useEffect } from 'react';
import { useAppInformation } from './shell/appInformation';

// Sets the title of the browser tab: what is specific to the screen first, then the short title of
// the application, for example `My tasks - Cockpit`. The screen passes a text in the language of
// the user, so the title follows a switch of the language. It never holds a count, because a title
// that keeps changing draws the eye for nothing.
export function useDocumentTitle(whatTheScreenShows: string) {
  const { titleShort } = useAppInformation();
  useEffect(() => {
    document.title = `${whatTheScreenShows} - ${titleShort}`;
  }, [whatTheScreenShows, titleShort]);
}
