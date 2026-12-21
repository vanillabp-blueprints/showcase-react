import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CssBaseline, ThemeProvider } from '@mui/material';
import '@acme/bc-theme/tokens.css';
import '@acme/bc-theme/rows.css';
import { BrowserRouter } from 'react-router';
// Sets the base path on the clients of the GUI API before anything else talks to the server.
import './api/clients';
import { LanguageProvider } from './i18n/i18n';
import { App } from './shell/App';
import { muiThemeFor } from './theme/muiTheme';

// The cockpit shows the light look of the design system. The dark look needs the switch of the menu.
const theme = muiThemeFor('light');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <LanguageProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </LanguageProvider>
    </ThemeProvider>
  </StrictMode>,
);
