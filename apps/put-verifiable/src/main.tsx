import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import CssBaseline from '@mui/material/CssBaseline';
import { HelmetProvider } from 'react-helmet-async';

import App from './App';
import { ThemeContextProvider } from './contexts/ThemeContext';
import { VerificationProvider } from './components/VerificationProvider';
import { createDefaultMockResolver } from '@open-verifiable/mock-registry';

// Create mock resolver with theme data
const mockResolver = createDefaultMockResolver();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HelmetProvider>
      <BrowserRouter>
        <ThemeContextProvider resourceResolver={mockResolver}>
          <CssBaseline />
          <VerificationProvider>
            <App />
          </VerificationProvider>
        </ThemeContextProvider>
      </BrowserRouter>
    </HelmetProvider>
  </React.StrictMode>
);
