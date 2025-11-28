import { Routes, Route } from 'react-router-dom';
import { Box, Container, Typography } from '@mui/material';
import { cssVariables } from './utils/cssVariables';
import { useTheme as useThemeContext } from './contexts/ThemeContext';

import { AppRouter } from './router/AppRouter';
import { Navigation } from './components/Navigation';
import { AccessibleFooter } from './components/AccessibleFooter';
import { ThemedHeader, ThemedFooter } from './components/themed';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineBanner } from './components/OfflineBanner';
import { VerificationBanner } from './components/VerificationBanner';
import { ContentCredentialsProvider } from './contexts/ContentCredentialsContext';
import { PageDataProvider } from './contexts/PageDataContext';
import ContentCredentialsList from './components/ContentCredentialsList';
import { loadSnapshot } from './utils/snapshotLoader';
import { useState, useEffect } from 'react';

function App() {
  const { currentTheme, isLoading } = useThemeContext();
  const [routes, setRoutes] = useState<any[]>([]);
  
  console.log('App render - isLoading:', isLoading, 'currentTheme:', currentTheme?.id);
  
  // Load routes from snapshot
  useEffect(() => {
    const loadRoutes = async () => {
      try {
        const snapshot = await loadSnapshot();
        const snapshotRoutes = snapshot?.routes || [];
        setRoutes(snapshotRoutes);
      } catch (error) {
        console.error('Failed to load routes:', error);
        setRoutes([]);
      }
    };
    
    loadRoutes();
  }, []);
  
  // Determine navigation variant and header/footer usage
  const navVariant = currentTheme?.navigation?.variant || 'header';
  const isSidebarNav = navVariant === 'sidebar';
  const useNavigation = navVariant !== 'header';
  const useThemedFooter = currentTheme?.footer?.variant && currentTheme.footer.variant !== 'standard';
  
  // Sidebar width only matters for sidebar
  const sidebarWidth = isSidebarNav ? cssVariables.getAppVariable('--app-sidebar-width', '240px') : '0px';
  
  // Show loading state while themes are being loaded
  if (isLoading) {
    return (
      <ErrorBoundary>
        <ContentCredentialsProvider>
          <Box sx={{ 
            display: 'flex', 
            justifyContent: 'center', 
            alignItems: 'center', 
            minHeight: '100vh',
            backgroundColor: 'background.default'
          }}>
            <Typography variant="h6" color="text.secondary">
              Loading themes...
            </Typography>
          </Box>
        </ContentCredentialsProvider>
      </ErrorBoundary>
    );
  }
  
  return (
    <ErrorBoundary>
      <ContentCredentialsProvider>
        <PageDataProvider routes={routes}>
          <Box sx={{ display: 'flex', flexDirection: isSidebarNav ? 'row' : 'column', minHeight: '100vh' }}>
        {/* Use Navigation for any non-header nav variant (drawer, sidebar, etc.) */}
        {useNavigation ? <Navigation /> : <ThemedHeader />}
          
          <Box sx={{ 
            flex: 1, 
            display: 'flex', 
            flexDirection: 'column',
            ml: sidebarWidth,
            transition: 'margin-left 0.3s ease',
          }}>
            <OfflineBanner />
            <VerificationBanner />
            
            <Box sx={{ flex: 1 }}>
              <Container 
                maxWidth={false}
                sx={{ 
                  py: cssVariables.getAppVariable('--app-section-spacing', '24px'),
                  px: cssVariables.getAppVariable('--app-content-padding-x', '24px'),
                  maxWidth: cssVariables.getAppVariable('--app-content-max-width', '1200px'),
                  margin: '0 auto',
                }}
              >
                <Routes>
                  <Route path="/*" element={<AppRouter />} />
                </Routes>
              </Container>
            </Box>
            
            {/* Use ThemedFooter if theme specifies custom footer */}
            {useThemedFooter ? <ThemedFooter /> : <AccessibleFooter />}
          </Box>
        </Box>
        
        {/* Global Content Credentials List */}
        <ContentCredentialsList />
        </PageDataProvider>
      </ContentCredentialsProvider>
    </ErrorBoundary>
  );
}

export default App;
