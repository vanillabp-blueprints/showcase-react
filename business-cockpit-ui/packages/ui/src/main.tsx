import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@acme/bc-theme/tokens.css';
import '@acme/bc-theme/rows.css';
import { BrowserRouter } from 'react-router';
// Sets the base path on the clients of the GUI API before anything else talks to the server.
import './api/clients';
import { LanguageProvider } from './i18n/i18n';
import { App } from './shell/App';
import { ThemeChoiceProvider } from './theme/ThemeChoice';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeChoiceProvider>
      <LanguageProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </LanguageProvider>
    </ThemeChoiceProvider>
  </StrictMode>,
);
