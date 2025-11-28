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
  Typography,
  alpha,
  Slide,
  Fade,
} from '@mui/material';
import {
  Menu as MenuIcon,
  Close as CloseIcon,
  Search as SearchIcon,
  Wifi as WifiIcon,
  WifiOff as WifiOffIcon,
  VerifiedUser as VerifiedUserIcon,
  Security as SecurityIcon,
} from '@mui/icons-material';
import { Link, useLocation } from 'react-router-dom';
import { ThemeToggle } from '../ThemeToggle';
import { useVerification } from '../VerificationProvider';
import { cssVariables } from '../../utils/cssVariables';
import { loadSnapshot } from '../../utils/snapshotLoader';
import { useTheme as useThemeContext } from '../../contexts/ThemeContext';
import { getRouteMetadata } from '../../utils/routeMetadata';

interface NavItem {
  label: string;
  path: string;
}

// Route labels are now handled dynamically via routeMetadata utility

export const ThemedHeader: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navItems, setNavItems] = useState<NavItem[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  
  const theme = useTheme();
  const { currentTheme } = useThemeContext();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const location = useLocation();
  const { isOnline, verificationStatus } = useVerification();

  // Get header config from theme or use defaults
  const headerConfig = currentTheme?.header || {
    variant: 'standard',
    height: 'normal',
    logoPosition: 'left',
    showBrand: true,
    showSearch: false,
    style: 'elevated',
  };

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

  const handleSearchToggle = () => {
    setSearchOpen(!searchOpen);
  };

  // Get height based on config
  const getHeaderHeight = () => {
    switch (headerConfig.height) {
      case 'compact': return '48px';
      case 'tall': return '80px';
      default: return '64px';
    }
  };

  // Get header styles based on variant and style
  const getHeaderStyles = () => {
    const baseStyles = {
      height: getHeaderHeight(),
      transition: 'all 0.3s ease',
    };

    switch (headerConfig.style) {
      case 'glass':
        return {
          ...baseStyles,
          backgroundColor: alpha(theme.palette.background.paper, 0.8),
          backdropFilter: 'blur(10px)',
          borderBottom: `1px solid ${alpha(theme.palette.divider, 0.1)}`,
        };
      case 'gradient':
        return {
          ...baseStyles,
          background: `linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.secondary.main} 100%)`,
          color: theme.palette.primary.contrastText,
        };
      case 'flat':
        return {
          ...baseStyles,
          backgroundColor: theme.palette.background.paper,
          boxShadow: 'none',
          borderBottom: `1px solid ${theme.palette.divider}`,
        };
      default: // elevated
        return {
          ...baseStyles,
          backgroundColor: theme.palette.background.paper,
          boxShadow: theme.shadows[2],
        };
    }
  };

  // Logo component with positioning
  const Logo = () => (
    <Box
      component={Link}
      to="/"
      sx={{
        display: 'flex',
        alignItems: 'center',
        textDecoration: 'none',
        fontSize: headerConfig.height === 'compact' ? '1.25rem' : '1.5rem',
        fontWeight: 'bold',
        color: 'inherit',
        '&:hover': { opacity: 0.8 },
        ...(headerConfig.logoPosition === 'center' && !isMobile && {
          position: 'absolute',
          left: '50%',
          transform: 'translateX(-50%)',
        }),
      }}
    >
      {headerConfig.showBrand && 'OpenVerifiable'}
    </Box>
  );

  // Status icons component
  const StatusIcons = () => (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <Tooltip title={isOnline ? 'Online' : 'Offline'}>
        <IconButton color="inherit" size="small">
          {isOnline ? <WifiIcon /> : <WifiOffIcon />}
        </IconButton>
      </Tooltip>
      <Tooltip title={`Verification: ${verificationStatus}`}>
        <IconButton color="inherit" size="small">
          {verificationStatus === 'verified' ? (
            <VerifiedUserIcon color="success" />
          ) : verificationStatus === 'error' ? (
            <SecurityIcon color="error" />
          ) : (
            <SecurityIcon />
          )}
        </IconButton>
      </Tooltip>
      <ThemeToggle />
    </Box>
  );

  // Search component
  const SearchComponent = () => (
    <Fade in={searchOpen}>
      <Box sx={{ position: 'absolute', top: '100%', left: 0, right: 0, p: 2, backgroundColor: 'background.paper', boxShadow: 2 }}>
        <Typography variant="body2">Search functionality coming soon...</Typography>
      </Box>
    </Fade>
  );

  // Mobile drawer
  const drawer = (
    <Box sx={{ width: 250 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', p: 2 }}>
        <Logo />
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

  // Render different header variants
  const renderHeaderContent = () => {
    switch (headerConfig.variant) {
      case 'minimal':
        return (
          <Toolbar sx={{ minHeight: getHeaderHeight() }}>
            <Logo />
            <Box sx={{ ml: 'auto' }}>
              <StatusIcons />
              {isMobile && (
                <IconButton color="inherit" onClick={handleDrawerToggle}>
                  <MenuIcon />
                </IconButton>
              )}
            </Box>
          </Toolbar>
        );

      case 'prominent':
        return (
          <Box>
            <Toolbar sx={{ minHeight: getHeaderHeight() }}>
              <Logo />
              <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: 1 }}>
                {headerConfig.showSearch && (
                  <IconButton color="inherit" onClick={handleSearchToggle}>
                    <SearchIcon />
                  </IconButton>
                )}
                <StatusIcons />
                {isMobile && (
                  <IconButton color="inherit" onClick={handleDrawerToggle}>
                    <MenuIcon />
                  </IconButton>
                )}
              </Box>
            </Toolbar>
            {!isMobile && (
              <Box sx={{ px: 2, pb: 1 }}>
                <Box sx={{ display: 'flex', gap: 1 }}>
                  {navItems.map((item) => (
                    <Button
                      key={item.path}
                      component={Link}
                      to={item.path}
                      sx={{
                        color: location.pathname === item.path ? 'secondary.main' : 'inherit',
                        fontWeight: location.pathname === item.path ? 700 : 500,
                      }}
                    >
                      {item.label}
                    </Button>
                  ))}
                </Box>
              </Box>
            )}
          </Box>
        );

      case 'transparent':
        return (
          <Toolbar sx={{ minHeight: getHeaderHeight() }}>
            <Logo />
            <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: 1 }}>
              {!isMobile && navItems.map((item) => (
                <Button
                  key={item.path}
                  component={Link}
                  to={item.path}
                  sx={{
                    color: location.pathname === item.path ? 'secondary.main' : 'inherit',
                    fontWeight: location.pathname === item.path ? 700 : 500,
                    backgroundColor: location.pathname === item.path ? alpha(theme.palette.secondary.main, 0.1) : 'transparent',
                  }}
                >
                  {item.label}
                </Button>
              ))}
              <StatusIcons />
              {isMobile && (
                <IconButton color="inherit" onClick={handleDrawerToggle}>
                  <MenuIcon />
                </IconButton>
              )}
            </Box>
          </Toolbar>
        );

      case 'split':
        return (
          <Toolbar sx={{ minHeight: getHeaderHeight(), justifyContent: 'space-between' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <Logo />
              {!isMobile && (
                <Box sx={{ display: 'flex', gap: 1 }}>
                  {navItems.slice(0, 3).map((item) => (
                    <Button
                      key={item.path}
                      component={Link}
                      to={item.path}
                      size="small"
                      sx={{
                        color: location.pathname === item.path ? 'primary.main' : 'text.primary',
                        fontWeight: location.pathname === item.path ? 700 : 500,
                      }}
                    >
                      {item.label}
                    </Button>
                  ))}
                </Box>
              )}
            </Box>
            
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              {!isMobile && navItems.slice(3).map((item) => (
                <Button
                  key={item.path}
                  component={Link}
                  to={item.path}
                  size="small"
                  sx={{
                    color: location.pathname === item.path ? 'primary.main' : 'text.primary',
                    fontWeight: location.pathname === item.path ? 700 : 500,
                  }}
                >
                  {item.label}
                </Button>
              ))}
              <StatusIcons />
              {isMobile && (
                <IconButton color="inherit" onClick={handleDrawerToggle}>
                  <MenuIcon />
                </IconButton>
              )}
            </Box>
          </Toolbar>
        );

      default: // standard
        return (
          <Toolbar sx={{ minHeight: getHeaderHeight() }}>
            <Logo />
            <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: 1 }}>
              {!isMobile && navItems.map((item) => (
                <Button
                  key={item.path}
                  component={Link}
                  to={item.path}
                  sx={{
                    color: location.pathname === item.path ? 'primary.main' : 'text.primary',
                    fontWeight: location.pathname === item.path ? 700 : 500,
                    backgroundColor: location.pathname === item.path ? 'primary.50' : 'transparent',
                  }}
                >
                  {item.label}
                </Button>
              ))}
              {headerConfig.showSearch && (
                <IconButton color="inherit" onClick={handleSearchToggle}>
                  <SearchIcon />
                </IconButton>
              )}
              <StatusIcons />
              {isMobile && (
                <IconButton color="inherit" onClick={handleDrawerToggle}>
                  <MenuIcon />
                </IconButton>
              )}
            </Box>
          </Toolbar>
        );
    }
  };

  return (
    <>
      <AppBar 
        position="sticky" 
        elevation={headerConfig.style === 'elevated' ? 2 : 0}
        sx={{
          ...getHeaderStyles(),
          position: 'relative',
        }}
        data-header-variant={headerConfig.variant}
        data-header-style={headerConfig.style}
      >
        <Container maxWidth="xl">
          {renderHeaderContent()}
        </Container>
        {headerConfig.showSearch && <SearchComponent />}
      </AppBar>

      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={handleDrawerToggle}
        ModalProps={{
          keepMounted: true,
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
