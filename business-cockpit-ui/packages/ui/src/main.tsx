import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CssBaseline } from '@mui/material';
import '@acme/bc-theme/rows.css';
import { BrowserRouter } from 'react-router';
// Sets the base path on the clients of the GUI API before anything else talks to the server.
import './api/clients';
import { LanguageProvider } from './i18n/i18n';
import { App } from './shell/App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CssBaseline />
    <LanguageProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </LanguageProvider>
  </StrictMode>,
);
