import React, { useState, useEffect } from 'react';
import {
  AppBar,
  Toolbar,
  Button,
  Box,
  IconButton,
  Drawer,
  List,
  ListItem,
  ListItemText,
  useMediaQuery,
  useTheme,
  Container,
  Tooltip,
} from '@mui/material';
import { Menu as MenuIcon, Close as CloseIcon } from '@mui/icons-material';
import {
  Security as SecurityIcon,
  WifiOff as OfflineIcon,
  CheckCircle as VerifiedIcon,
  Error as ErrorIcon,
} from '@mui/icons-material';
import { Link, useLocation } from 'react-router-dom';
import { ThemeToggle } from './ThemeToggle';
import { useVerification } from './VerificationProvider';
import { cssVariables } from '../utils/cssVariables';
import { loadSnapshot } from '../utils/snapshotLoader';
import { getRouteMetadata } from '../utils/routeMetadata';

interface NavItem {
  label: string;
  path: string;
}

// Route labels are now handled dynamically via routeMetadata utility

export const Header: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navItems, setNavItems] = useState<NavItem[]>([]);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const location = useLocation();
  const { isOnline, verificationStatus } = useVerification();

  // Load navigation items from snapshot
  useEffect(() => {
    const loadNavItems = async () => {
      try {
        const snapshot = await loadSnapshot();
        const routes = snapshot?.routes || [];
        
        // Generate navigation items dynamically from route metadata
        const items: NavItem[] = routes.map((route: any) => {
          const metadata = getRouteMetadata(route);
          return {
            label: metadata.label,
            path: route.path,
          };
        });
        
        setNavItems(items);
      } catch (error) {
        console.error('Failed to load navigation items:', error);
        // Fallback to default items
        setNavItems([
          { label: 'Home', path: '/' },
          { label: 'About', path: '/about' },
          { label: 'Schema Registry', path: '/schema-registry' },
        ]);
      }
    };

    loadNavItems();
  }, []);

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  const drawer = (
      <Box sx={{ width: 250 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', p: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', fontSize: '1.25rem', fontWeight: 'bold' }}>
            OpenVerifiable
          </Box>
          <IconButton onClick={handleDrawerToggle}>
            <CloseIcon />
          </IconButton>
        </Box>
      <List>
        {navItems.map((item) => (
          <ListItem 
            key={item.path}
            component={Link}
            to={item.path}
            onClick={handleDrawerToggle}
            sx={{
              color: location.pathname === item.path ? 'primary.main' : 'text.primary',
              backgroundColor: location.pathname === item.path ? 'primary.50' : 'transparent',
            }}
          >
            <ListItemText primary={item.label} />
          </ListItem>
        ))}
      </List>
    </Box>
  );

  return (
    <>
      <AppBar 
        position="sticky" 
        elevation={0}
        className="app-header"
        sx={{ 
          height: cssVariables.getAppVariable('--app-header-height', '64px'),
          transition: cssVariables.getAppVariable('--app-transition', 'all 0.2s ease'),
        }}
      >
        <Container maxWidth="xl">
          <Toolbar sx={{ px: { xs: 0, sm: 2 } }}>
            <Box
              component={Link}
              to="/"
              sx={{
                display: 'flex',
                alignItems: 'center',
                textDecoration: 'none',
                mr: 4,
                fontSize: '1.5rem',
                fontWeight: 'bold',
                color: 'inherit',
                '&:hover': {
                  opacity: 0.8,
                },
              }}
            >
              OpenVerifiable
            </Box>

            {isMobile ? (
              <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: 1 }}>
                {/* Verification Status Icons */}
                <Tooltip title={isOnline ? 'Online' : 'Offline'}>
                  <IconButton color="inherit" size="small">
                    {isOnline ? <VerifiedIcon /> : <OfflineIcon />}
                  </IconButton>
                </Tooltip>
                
                <Tooltip title={`Verification: ${verificationStatus}`}>
                  <IconButton color="inherit" size="small">
                    {verificationStatus === 'verified' ? (
                      <VerifiedIcon color="success" />
                    ) : verificationStatus === 'error' ? (
                      <ErrorIcon color="error" />
                    ) : (
                      <SecurityIcon />
                    )}
                  </IconButton>
                </Tooltip>
                
                <ThemeToggle />
                <IconButton
                  color="inherit"
                  aria-label="open drawer"
                  edge="start"
                  onClick={handleDrawerToggle}
                  sx={{ color: 'text.primary' }}
                >
                  <MenuIcon />
                </IconButton>
              </Box>
            ) : (
              <Box sx={{ display: 'flex', ml: 'auto', gap: 1, alignItems: 'center' }}>
                {navItems.map((item) => (
                  <Button
                    key={item.path}
                    component={Link}
                    to={item.path}
                    sx={{
                      color: location.pathname === item.path ? 'primary.main' : 'text.primary',
                      fontWeight: location.pathname === item.path ? 700 : 500,
                      backgroundColor: location.pathname === item.path ? 'primary.50' : 'transparent',
                      '&:hover': {
                        backgroundColor: 'primary.50',
                        color: 'primary.main',
                      },
                    }}
                  >
                    {item.label}
                  </Button>
                ))}
                
                {/* Verification Status Icons */}
                <Tooltip title={isOnline ? 'Online' : 'Offline'}>
                  <IconButton color="inherit" size="small">
                    {isOnline ? <VerifiedIcon /> : <OfflineIcon />}
                  </IconButton>
                </Tooltip>
                
                <Tooltip title={`Verification: ${verificationStatus}`}>
                  <IconButton color="inherit" size="small">
                    {verificationStatus === 'verified' ? (
                      <VerifiedIcon color="success" />
                    ) : verificationStatus === 'error' ? (
                      <ErrorIcon color="error" />
                    ) : (
                      <SecurityIcon />
                    )}
                  </IconButton>
                </Tooltip>
                
                <ThemeToggle />
              </Box>
            )}
          </Toolbar>
        </Container>
      </AppBar>

      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={handleDrawerToggle}
        ModalProps={{
          keepMounted: true, // Better open performance on mobile.
        }}
        sx={{
          display: { xs: 'block', md: 'none' },
          '& .MuiDrawer-paper': { boxSizing: 'border-box', width: 250 },
        }}
      >
        {drawer}
      </Drawer>
    </>
  );
};
