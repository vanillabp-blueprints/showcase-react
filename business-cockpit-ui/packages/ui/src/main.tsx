import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CssBaseline, Typography } from '@mui/material';
// Sets the base path on both clients of the GUI API before anything else talks to the server.
import './api/clients';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CssBaseline />
    <Typography variant="h1">ACME Business Cockpit</Typography>
  </StrictMode>,
);
