import { LogtoProvider, LogtoConfig } from '@logto/react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ThemeProvider, createTheme, CssBaseline } from '@mui/material';
import { UploadPage } from './pages/UploadPage.js';
import { VerifyPage } from './pages/VerifyPage.js';
import { VerifyInputPage } from './pages/VerifyInputPage.js';
import { AuthCallback } from './pages/AuthCallback.js';
import { Navigation } from './components/Navigation.js';

// Logto configuration
// Use environment variable if available (set by ngrok tunnel), otherwise fallback to localhost
const logtoConfig: LogtoConfig = {
  endpoint: import.meta.env.VITE_LOGTO_ENDPOINT || 'http://localhost:3001',
  appId: import.meta.env.VITE_LOGTO_APP_ID || 'temp-will-load', // Loaded from DB on mount
  resources: ['https://default.logto.app/api']
};

// Material UI theme
const theme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#667eea',
    },
    secondary: {
      main: '#764ba2',
    },
  },
});

function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <LogtoProvider config={logtoConfig}>
        <BrowserRouter>
          <Navigation />
          <Routes>
            <Route path="/" element={<UploadPage />} />
            <Route path="/verify" element={<VerifyInputPage />} />
            <Route path="/verify/:hash" element={<VerifyPage />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
          </Routes>
        </BrowserRouter>
      </LogtoProvider>
    </ThemeProvider>
  );
}

export default App;
