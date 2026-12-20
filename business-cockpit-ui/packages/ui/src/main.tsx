import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CssBaseline, Typography } from '@mui/material';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CssBaseline />
    <Typography variant="h1">ACME Business Cockpit</Typography>
  </StrictMode>,
);
