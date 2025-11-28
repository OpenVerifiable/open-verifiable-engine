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
  Tabs,
  Tab,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Paper,
  Breadcrumbs,
  Typography,
} from '@mui/material';
import { SelectChangeEvent } from '@mui/material/Select';
import {
  Menu as MenuIcon,
  Close as CloseIcon,
  Wifi as WifiIcon,
  WifiOff as WifiOffIcon,
  Home as HomeIcon,
  Info as InfoIcon,
  Storage as StorageIcon,
  Security as SecurityIcon,
  VerifiedUser as VerifiedUserIcon,
  Verified as VerifiedIcon,
  ExpandLess,
  ExpandMore,
  ReceiptLong as ReceiptLongIcon,
} from '@mui/icons-material';
import { Link, useLocation } from 'react-router-dom';
import { ThemeToggle } from './ThemeToggle';
import { useVerification } from './VerificationProvider';
import { cssVariables } from '../utils/cssVariables';
import { loadSnapshot } from '../utils/snapshotLoader';
import { useTheme as useThemeContext } from '../contexts/ThemeContext';
import { ThemeConfig } from '../utils/themeLoader';
import { getRouteMetadata } from '../utils/routeMetadata';
// Removed accessible theme hook usage
import { VerifiableLogo } from './VerifiableLogo';
import { TrustInformationPopup } from './TrustInformationPopup';
import { RendererInspector } from './RendererInspector';

interface NavItem {
  label: string;
  path: string;
  icon?: React.ReactNode;
}

// Route configuration is now handled dynamically via routeMetadata utility

interface NavigationProps {
  variant?: ThemeConfig['navigation'];
}

export const Navigation: React.FC<NavigationProps> = ({ variant }: NavigationProps) => {
  const [navItems, setNavItems] = useState<NavItem[]>([]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // const [selectedRoute, setSelectedRoute] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [trustPopupOpen, setTrustPopupOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  
  const theme = useTheme();
  const { currentTheme } = useThemeContext();
  // Use MUI theme directly
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const location = useLocation();
  const { isOnline, verificationStatus } = useVerification();

  // Force re-render when theme changes
  useEffect(() => {
    console.log('=== Navigation useEffect - Theme Changed ===');
    console.log('Previous theme ID:', currentTheme?.id);
    console.log('Theme navigation config:', currentTheme?.navigation);
    console.log('============================================');
  }, [currentTheme]);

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
            icon: metadata.icon,
          };
        });
        
        setNavItems(items);
      } catch (error) {
        console.error('Failed to load navigation items:', error);
        // Fallback to basic navigation items
        setNavItems([
          { label: 'Home', path: '/', icon: <HomeIcon /> },
          { label: 'About', path: '/about', icon: <InfoIcon /> },
          { label: 'Schema Registry', path: '/schema-registry', icon: <StorageIcon /> },
          { label: 'Self-Verification', path: '/self-verification', icon: <VerifiedIcon /> },
          { label: 'OCA Demo', path: '/oca-demo', icon: <SecurityIcon /> },
        ]);
      }
    };

    loadNavItems();
  }, []);

  // useEffect(() => {
  //   setSelectedRoute(location.pathname);
  // }, [location.pathname]);

  // Get navigation config from current theme or use defaults
  console.log('=== Navigation Config Determination ===');
  console.log('currentTheme?.navigation:', currentTheme?.navigation);
  console.log('variant prop:', variant);
  console.log('currentTheme exists:', !!currentTheme);
  console.log('currentTheme.id:', currentTheme?.id);
  
  let navConfig = currentTheme?.navigation || variant || {
    variant: 'header',
    position: 'top',
    style: 'standard',
    behavior: 'sticky',
    showIcons: true,
    showLabels: true,
  };
  
  console.log('navConfig after assignment:', navConfig);
  console.log('========================================');

  // Themes should be self-contained and not require hardcoded mappings
  // If a theme doesn't have navigation config, it will use the default above

  console.log('=== Navigation Debug ===');
  console.log('Current theme ID:', currentTheme?.id);
  console.log('Current theme name:', currentTheme?.name);
  console.log('Theme navigation config:', currentTheme?.navigation);
  console.log('Variant prop passed to Navigation:', variant);
  console.log('Final navigation config:', navConfig);
  console.log('Using variant:', navConfig.variant);
  console.log('Navigation config source:', currentTheme?.navigation ? 'theme' : variant ? 'prop' : 'default');
  console.log('========================');

  // Status icons component
  const StatusIcons = () => (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      {/* Network status */}
      <Tooltip title={isOnline ? 'Online' : 'Offline'}>
        <IconButton color="inherit" size="small">
          {isOnline ? <WifiIcon /> : <WifiOffIcon />}
        </IconButton>
      </Tooltip>
      {/* Combined verification status and trust information */}
      <Tooltip title={currentTheme?.siteDid ? "View Trust Information" : `Verification: ${verificationStatus}`}>
        <IconButton 
          color="inherit" 
          size="small"
          onClick={() => currentTheme?.siteDid && setTrustPopupOpen(true)}
        >
          {currentTheme?.siteDid ? (
            <VerifiedIcon color="primary" />
          ) : verificationStatus === 'verified' ? (
            <VerifiedUserIcon color="success" />
          ) : verificationStatus === 'error' ? (
            <SecurityIcon color="error" />
          ) : (
            <SecurityIcon />
          )}
        </IconButton>
      </Tooltip>
      {/* Nutrition label / renderer inspector */}
      <Tooltip title="Site Nutrition Label">
        <IconButton color="inherit" size="small" onClick={() => setInspectorOpen(true)}>
          <ReceiptLongIcon />
        </IconButton>
      </Tooltip>
      <ThemeToggle />
    </Box>
  );

  // Logo component with theme-aware styling
  const Logo = ({ compact = false }: { compact?: boolean } = {}) => (
    <VerifiableLogo 
      height={compact ? 32 : 40}
      width="auto"
      linkToHome={true}
      alt="OpenVerifiable Logo"
      navVariant={navConfig.variant}
      compact={compact}
      showTextFallback={true}
      textFallback="OpenVerifiable"
    />
  );

  // Header Navigation
  const HeaderNavigation = () => (
    <AppBar 
      position={navConfig.behavior === 'sticky' ? 'sticky' : 'static'}
      elevation={navConfig.style === 'elevated' ? 4 : 0}
      sx={{
        backgroundColor: navConfig.style === 'transparent' ? 'transparent' : theme.palette.background.default,
        backdropFilter: navConfig.style === 'glass' ? 'blur(10px)' : 'none',
        height: cssVariables.getAppVariable('--app-header-height', '64px'),
        color: theme.palette.text.primary,
      }}
    >
      <Container maxWidth="xl">
        <Toolbar>
          <Logo />
          <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: 1 }}>
            {!isMobile && navItems.map((item: NavItem) => (
              <Button
                key={item.path}
                component={Link}
                to={item.path}
                startIcon={navConfig.showIcons ? item.icon : undefined}
                sx={{
                  color: location.pathname === item.path ? theme.palette.primary.main : theme.palette.text.primary,
                  fontWeight: location.pathname === item.path ? 700 : 500,
                  '&:hover': {
                    backgroundColor: theme.palette.action.hover,
                    color: theme.palette.text.primary,
                  },
                }}
              >
                {navConfig.showLabels ? item.label : ''}
              </Button>
            ))}
            <StatusIcons />
            {isMobile && (
              <IconButton sx={{ color: theme.palette.text.primary }} onClick={() => setMobileOpen(true)}>
                <MenuIcon />
              </IconButton>
            )}
          </Box>
        </Toolbar>
      </Container>
    </AppBar>
  );

  // Drawer Navigation
  const DrawerNavigation = () => (
    <>
      <Box sx={{ position: 'fixed', top: 16, left: 16, zIndex: 1300, display: drawerOpen ? 'none' : 'block' }}>
        <IconButton 
          className="drawer-trigger"
          onClick={() => setDrawerOpen(true)}
          sx={{ 
            backgroundColor: 'primary.main', 
            color: 'white',
            '&:hover': { backgroundColor: 'primary.dark' }
          }}
        >
          <MenuIcon />
        </IconButton>
      </Box>
      <Drawer
        anchor="left"
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        sx={{
          '& .MuiDrawer-paper': {
            width: 280,
            backgroundColor: 'background.paper',
            borderRadius: navConfig.style === 'minimal' ? 0 : '0 16px 16px 0',
          }
        }}
        PaperProps={{
          'data-nav-variant': 'drawer'
        }}
      >
        <Box sx={{ p: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Logo />
          <IconButton onClick={() => setDrawerOpen(false)}>
            <CloseIcon />
          </IconButton>
        </Box>
        <List>
          {navItems.map((item: NavItem) => (
            <ListItem
              key={item.path}
              component={Link}
              to={item.path}
              onClick={() => setDrawerOpen(false)}
              sx={{
                backgroundColor: location.pathname === item.path ? theme.palette.action.selected : 'transparent',
                color: location.pathname === item.path ? theme.palette.primary.main : theme.palette.text.primary,
                '&:hover': { backgroundColor: theme.palette.action.hover },
              }}
            >
              {navConfig.showIcons && (
                <Box sx={{ mr: 2, display: 'flex', alignItems: 'center' }}>
                  {item.icon}
                </Box>
              )}
              <ListItemText primary={item.label} />
            </ListItem>
          ))}
        </List>
        <Box sx={{ mt: 'auto', p: 2 }}>
          <StatusIcons />
        </Box>
      </Drawer>
    </>
  );

  // Sidebar Navigation
  const SidebarNavigation = () => {
    const sidebarWidth = cssVariables.getAppVariable('--app-sidebar-width', '240px') || '240px';
    
    return (
      <Box sx={{ display: 'flex', height: '100vh' }}>
        <Paper
          data-nav-variant="sidebar"
          elevation={navConfig.style === 'elevated' ? 4 : 1}
          sx={{
            width: sidebarCollapsed ? 80 : sidebarWidth,
            height: '100vh',
            position: 'fixed',
            left: 0,
            top: 0,
            zIndex: 1200,
            transition: 'width 0.3s ease',
            backgroundColor: theme.palette.background.default,
            borderRadius: 0,
            borderRight: '1px solid',
            borderColor: 'divider',
          }}
        >
        <Box sx={{ 
          p: 2, 
          display: 'flex', 
          flexDirection: sidebarCollapsed ? 'column' : 'row',
          justifyContent: 'space-between', 
          alignItems: 'center',
          gap: 0
        }}>
          <Logo />
          <IconButton onClick={() => setSidebarCollapsed(!sidebarCollapsed)}>
            {sidebarCollapsed ? <ExpandMore /> : <ExpandLess />}
          </IconButton>
        </Box>
        <List>
          {navItems.map((item: NavItem) => (
            <ListItem
              key={item.path}
              component={Link}
              to={item.path}
              sx={{
                backgroundColor: location.pathname === item.path ? theme.palette.action.selected : 'transparent',
                color: location.pathname === item.path ? theme.palette.primary.main : theme.palette.text.primary,
                '&:hover': { backgroundColor: theme.palette.action.hover },
                justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
              }}
            >
              {navConfig.showIcons && (
                <Box sx={{ mr: sidebarCollapsed ? 0 : 2, display: 'flex', alignItems: 'center' }}>
                  {item.icon}
                </Box>
              )}
              {!sidebarCollapsed && <ListItemText primary={item.label} />}
            </ListItem>
          ))}
        </List>
        {!sidebarCollapsed && (
          <Box sx={{ mt: 'auto', p: 2 }}>
            <StatusIcons />
          </Box>
        )}
      </Paper>
    </Box>
    );
  };

  // Floating Navigation
  const FloatingNavigation = () => (
    <Paper
      data-nav-variant="floating"
      elevation={8}
      sx={{
        position: 'fixed',
        top: navConfig.position?.includes('top') ? 20 : 'auto',
        bottom: navConfig.position?.includes('bottom') ? 20 : 'auto',
        right: navConfig.position?.includes('right') ? 20 : 'auto',
        left: navConfig.position?.includes('left') ? 20 : 'auto',
        zIndex: 1300,
        borderRadius: '24px',
        backgroundColor: navConfig.style === 'glass' 
          ? `${theme.palette.background.paper}E6` // 90% opacity
          : 'background.paper',
        backdropFilter: navConfig.style === 'glass' ? 'blur(10px)' : 'none',
        p: 1,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Logo compact={true} />
        <Box sx={{ width: 1, height: 24, backgroundColor: 'divider', mx: 0.5 }} />
        {navItems.slice(0, 4).map((item: NavItem) => (
          <Tooltip key={item.path} title={item.label}>
            <IconButton
              component={Link}
              to={item.path}
              sx={{
                color: location.pathname === item.path ? theme.palette.primary.main : theme.palette.text.secondary,
                backgroundColor: location.pathname === item.path ? theme.palette.action.selected : 'transparent',
              }}
            >
              {item.icon}
            </IconButton>
          </Tooltip>
        ))}
        <Box sx={{ width: 1, height: 24, backgroundColor: 'divider', mx: 0.5 }} />
        <ThemeToggle />
      </Box>
    </Paper>
  );

  // Tabs Navigation
  const TabsNavigation = () => (
    <AppBar data-nav-variant="tabs" position="sticky" elevation={0}>
      <Container maxWidth="xl">
        <Toolbar sx={{ justifyContent: 'space-between' }}>
          <Logo />
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <Tabs
              value={location.pathname}
              textColor="inherit"
              indicatorColor="secondary"
              sx={{ mr: 2 }}
            >
              {navItems.map((item: NavItem) => (
                <Tab
                  key={item.path}
                  label={item.label}
                  value={item.path}
                  icon={navConfig.showIcons ? item.icon : undefined}
                  iconPosition="start"
                  component={Link}
                  to={item.path}
                  sx={{ minHeight: 48 }}
                />
              ))}
            </Tabs>
            <StatusIcons />
          </Box>
        </Toolbar>
      </Container>
    </AppBar>
  );

  // Multiselect Navigation
  const MultiselectNavigation = () => (
    <AppBar position="sticky" elevation={2}>
      <Container maxWidth="xl">
        <Toolbar sx={{ justifyContent: 'space-between' }}>
          <Logo />
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <FormControl variant="outlined" size="small" sx={{ minWidth: 200 }}>
              <InputLabel sx={{ color: 'inherit' }}>Navigate to...</InputLabel>
              <Select
                value={location.pathname}
                onChange={(e: SelectChangeEvent<string>) => (window.location.href = e.target.value as string)}
                label="Navigate to..."
                sx={{
                  color: 'inherit',
                  '& .MuiOutlinedInput-notchedOutline': {
                    borderColor: 'rgba(255,255,255,0.5)',
                  },
                  '&:hover .MuiOutlinedInput-notchedOutline': {
                    borderColor: 'rgba(255,255,255,0.8)',
                  },
                }}
              >
                {navItems.map((item: NavItem) => (
                  <MenuItem key={item.path} value={item.path}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      {navConfig.showIcons && item.icon}
                      {item.label}
                    </Box>
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <StatusIcons />
          </Box>
        </Toolbar>
      </Container>
    </AppBar>
  );

  // Breadcrumb Navigation
  const BreadcrumbNavigation = () => {
    const pathSegments = location.pathname.split('/').filter(Boolean);
    const breadcrumbItems = [
      { label: 'Home', path: '/' },
      ...pathSegments.map((segment: string, index: number) => {
        const path = '/' + pathSegments.slice(0, index + 1).join('/');
        const metadata = getRouteMetadata({ path });
        return {
          label: metadata.label,
          path: path,
        };
      })
    ];

    return (
      <>
        <AppBar position="sticky" elevation={1} sx={{ backgroundColor: 'background.paper', color: 'text.primary' }}>
          <Container maxWidth="xl">
            <Toolbar sx={{ justifyContent: 'space-between' }}>
              <Logo />
              <StatusIcons />
            </Toolbar>
          </Container>
        </AppBar>
        <Box sx={{ backgroundColor: 'background.default', borderBottom: '1px solid', borderColor: 'divider', py: 1 }}>
          <Container maxWidth="xl">
            <Breadcrumbs sx={{ py: 1 }}>
              {breadcrumbItems.map((item, index) => (
                <Typography
                  key={item.path}
                  component={index === breadcrumbItems.length - 1 ? 'span' : Link}
                  to={item.path}
                  color={index === breadcrumbItems.length - 1 ? 'text.primary' : 'primary.main'}
                  sx={{
                    textDecoration: 'none',
                    '&:hover': index !== breadcrumbItems.length - 1 ? { textDecoration: 'underline' } : {},
                  }}
                >
                  {item.label}
                </Typography>
              ))}
            </Breadcrumbs>
          </Container>
        </Box>
      </>
    );
  };

  // Mobile drawer for all variants
  const MobileDrawer = () => (
    <Drawer
      variant="temporary"
      open={mobileOpen}
      onClose={() => setMobileOpen(false)}
      sx={{
        display: { xs: 'block', md: 'none' },
        '& .MuiDrawer-paper': { boxSizing: 'border-box', width: 250 },
      }}
    >
      <Box sx={{ p: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Logo />
        <IconButton onClick={() => setMobileOpen(false)}>
          <CloseIcon />
        </IconButton>
      </Box>
      <List>
        {navItems.map((item: NavItem) => (
          <ListItem
            key={item.path}
            component={Link}
            to={item.path}
            onClick={() => setMobileOpen(false)}
            sx={{
              backgroundColor: location.pathname === item.path ? theme.palette.action.selected : 'transparent',
              color: location.pathname === item.path ? theme.palette.primary.main : theme.palette.text.primary,
            }}
          >
            {navConfig.showIcons && (
              <Box sx={{ mr: 2, display: 'flex', alignItems: 'center' }}>
                {item.icon}
              </Box>
            )}
            <ListItemText primary={item.label} />
          </ListItem>
        ))}
      </List>
    </Drawer>
  );

  // Render appropriate navigation variant
  const renderNavigation = () => {
    switch (navConfig.variant) {
      case 'drawer':
        return <DrawerNavigation />;
      case 'sidebar':
        return <SidebarNavigation />;
      case 'floating':
        return <FloatingNavigation />;
      case 'tabs':
        return <TabsNavigation />;
      case 'multiselect':
        return <MultiselectNavigation />;
      case 'breadcrumb':
        return <BreadcrumbNavigation />;
      default:
        return <HeaderNavigation />;
    }
  };

  return (
    <>
      {renderNavigation()}
      {isMobile && <MobileDrawer />}
      {currentTheme?.siteDid && (
        <TrustInformationPopup
          open={trustPopupOpen}
          onClose={() => setTrustPopupOpen(false)}
          siteDid={currentTheme.siteDid}
        />
      )}
      <RendererInspector open={inspectorOpen} onClose={() => setInspectorOpen(false)} />
    </>
  );
};

export default Navigation;
