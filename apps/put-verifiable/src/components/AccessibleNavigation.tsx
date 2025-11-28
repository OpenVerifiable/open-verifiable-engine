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
import {
  Menu as MenuIcon,
  Close as CloseIcon,
  Wifi as WifiIcon,
  WifiOff as WifiOffIcon,
  VerifiedUser as VerifiedUserIcon,
  Security as SecurityIcon,
} from '@mui/icons-material';
import { Link, useLocation } from 'react-router-dom';
import { ThemeToggle } from './ThemeToggle';
import { useVerification } from './VerificationProvider';
// Removed accessible theme hook
import { AccessibleText } from './AccessibleText';
import { loadSnapshot } from '../utils/snapshotLoader';
import { getRouteMetadata } from '../utils/routeMetadata';

interface NavItem {
  label: string;
  path: string;
  icon?: React.ReactNode;
}

// Route labels are now handled dynamically via routeMetadata utility

/**
 * Enhanced Navigation component with automatic contrast adjustment
 * Ensures text is always readable regardless of theme background
 */
export const AccessibleNavigation: React.FC = () => {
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
        // Fallback navigation items
        setNavItems([
          { label: 'Home', path: '/' },
          { label: 'About', path: '/about' },
          { label: 'Schema Registry', path: '/schema-registry' },
        ]);
      }
    };

    loadNavItems();
  }, []);

  // Status icons with accessible colors
  const StatusIcons = () => (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Tooltip title={isOnline ? 'Online' : 'Offline'}>
        <IconButton 
          size="small" 
          sx={{ color: theme.palette.text.primary }}
        >
          {isOnline ? <WifiIcon /> : <WifiOffIcon />}
        </IconButton>
      </Tooltip>
      <Tooltip title={`Verification: ${verificationStatus}`}>
        <IconButton 
          size="small" 
          sx={{ color: theme.palette.text.primary }}
        >
          {verificationStatus === 'verified' ? (
            <VerifiedUserIcon sx={{ color: theme.palette.success.main }} />
          ) : verificationStatus === 'error' ? (
            <SecurityIcon sx={{ color: theme.palette.error.main }} />
          ) : (
            <SecurityIcon />
          )}
        </IconButton>
      </Tooltip>
    </Box>
  );

  // Logo with accessible colors
  const Logo = () => (
    <AccessibleText
      component={Link}
      to="/"
      sx={{
        display: 'flex',
        alignItems: 'center',
        textDecoration: 'none',
        fontSize: '1.5rem',
        fontWeight: 'bold',
        color: theme.palette.primary.main,
        '&:hover': { 
          opacity: 0.8,
          color: theme.palette.text.primary,
        },
      }}
    >
      OpenVerifiable
    </AccessibleText>
  );

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  return (
    <>
      <AppBar 
        position="sticky" 
        elevation={1}
        sx={{
          backgroundColor: theme.palette.background.default,
          borderBottom: `1px solid ${theme.palette.divider}`,
        }}
      >
        <Container maxWidth="xl">
          <Toolbar>
            <Logo />
            
            <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: 1 }}>
              {/* Desktop Navigation */}
              {!isMobile && navItems.map((item) => (
                <Button
                  key={item.path}
                  component={Link}
                  to={item.path}
                  sx={{
                    color: location.pathname === item.path 
                      ? theme.palette.primary.main 
                      : theme.palette.text.primary,
                    fontWeight: location.pathname === item.path ? 700 : 500,
                    '&:hover': {
                      backgroundColor: theme.palette.action.hover,
                      color: theme.palette.text.primary,
                    },
                  }}
                >
                  {item.label}
                </Button>
              ))}
              
              <StatusIcons />
              
              {/* Mobile menu button */}
              {isMobile && (
                <IconButton 
                  onClick={handleDrawerToggle}
                  sx={{ color: theme.palette.text.primary }}
                >
                  <MenuIcon />
                </IconButton>
              )}
            </Box>
          </Toolbar>
        </Container>
      </AppBar>

      {/* Mobile Drawer */}
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={handleDrawerToggle}
        sx={{
          display: { xs: 'block', md: 'none' },
          '& .MuiDrawer-paper': { 
            boxSizing: 'border-box', 
            width: 250,
            backgroundColor: theme.palette.background.paper,
          },
        }}
      >
        <Box sx={{ 
          p: 2, 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          borderBottom: `1px solid ${theme.palette.divider}`,
        }}>
          <Logo />
          <IconButton 
            onClick={handleDrawerToggle}
            sx={{ color: theme.palette.text.primary }}
          >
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
                backgroundColor: location.pathname === item.path 
                  ? theme.palette.action.selected 
                  : 'transparent',
                color: location.pathname === item.path 
                  ? theme.palette.primary.main 
                  : theme.palette.text.primary,
                '&:hover': { 
                  backgroundColor: theme.palette.action.hover,
                },
              }}
            >
              <ListItemText 
                primary={item.label}
                sx={{
                  '& .MuiListItemText-primary': {
                    fontWeight: location.pathname === item.path ? 700 : 400,
                  }
                }}
              />
            </ListItem>
          ))}
        </List>
        
        <Box sx={{ mt: 'auto', p: 2, borderTop: `1px solid ${theme.palette.divider}` }}>
          <StatusIcons />
        </Box>
      </Drawer>
    </>
  );
};
