/**
 * Modular Navigation Component
 * 
 * This component uses navigation configuration loaded from DID-linked resources
 * instead of hardcoded navigation items.
 */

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
  ListItemIcon,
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
  Collapse,
  Divider,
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
  Group as GroupIcon,
  Code as CodeIcon,
  Security as SecurityIcon,
  VerifiedUser as VerifiedUserIcon,
  Verified as VerifiedIcon,
  ExpandLess,
  ExpandMore,
  ReceiptLong as ReceiptLongIcon,
  Work as WorkIcon,
  PhotoLibrary as PhotoLibraryIcon,
  ContactMail as ContactMailIcon,
  Article as ArticleIcon,
  LibraryBooks as LibraryBooksIcon,
  AdminPanelSettings as AdminPanelSettingsIcon,
  Person as PersonIcon,
} from '@mui/icons-material';
import { Link, useLocation } from 'react-router-dom';
import { ThemeToggle } from './ThemeToggle';
import { useVerification } from './VerificationProvider';
import { cssVariables } from '../utils/cssVariables';
import { loadSnapshot } from '../utils/snapshotLoader';
import { useTheme as useThemeContext } from '../contexts/ThemeContext';
import { NavigationConfigCredential, NavItem } from '@open-verifiable-did-linked-website-renderer/core';

// Icon mapping for dynamic icon loading
const iconMap: Record<string, React.ComponentType<any>> = {
  HomeIcon,
  InfoIcon,
  WorkIcon,
  PhotoLibraryIcon,
  ContactMailIcon,
  ArticleIcon,
  LibraryBooksIcon,
  AdminPanelSettingsIcon,
  PersonIcon,
  StorageIcon,
  GroupIcon,
  CodeIcon,
  SecurityIcon,
  VerifiedUserIcon,
  VerifiedIcon,
  ReceiptLongIcon,
};

interface ModularNavigationProps {
  navigationConfig?: NavigationConfigCredential;
  themeConfig?: any;
  onThemeChange?: (themeId: string) => void;
  currentTheme?: string;
  availableThemes?: string[];
}

export const ModularNavigation: React.FC<ModularNavigationProps> = ({
  navigationConfig,
  themeConfig,
  onThemeChange,
  currentTheme,
  availableThemes = [],
}) => {
  const theme = useTheme();
  const location = useLocation();
  const { verificationStatus } = useVerification();
  const { theme: currentThemeContext, setTheme } = useThemeContext();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());
  const [snapshot, setSnapshot] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Load snapshot data
  useEffect(() => {
    const loadData = async () => {
      try {
        const snapshotData = await loadSnapshot();
        setSnapshot(snapshotData);
      } catch (error) {
        console.error('Failed to load snapshot:', error);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  // Get navigation structure from config
  const navigation = navigationConfig?.credentialSubject?.navigation;
  const primaryNav = navigation?.structure?.primary || [];
  const secondaryNav = navigation?.structure?.secondary || [];
  const footerNav = navigation?.structure?.footer || [];
  const contextualNav = navigation?.structure?.contextual || [];
  
  const navVariant = navigation?.behavior?.variant || 'drawer';
  const showIcons = navigation?.behavior?.showIcons ?? true;
  const showLabels = navigation?.behavior?.showLabels ?? true;
  const compact = navigation?.behavior?.compact ?? false;

  // Get icon component
  const getIcon = (iconName?: string) => {
    if (!iconName || !iconMap[iconName]) return null;
    const IconComponent = iconMap[iconName];
    return <IconComponent />;
  };

  // Handle mobile drawer toggle
  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  // Handle expandable menu items
  const handleExpandItem = (itemId: string) => {
    const newExpanded = new Set(expandedItems);
    if (newExpanded.has(itemId)) {
      newExpanded.delete(itemId);
    } else {
      newExpanded.add(itemId);
    }
    setExpandedItems(newExpanded);
  };

  // Render navigation item
  const renderNavItem = (item: NavItem, level: number = 0) => {
    const hasChildren = item.children && item.children.length > 0;
    const isExpanded = expandedItems.has(item.id);
    const isActive = location.pathname === item.href;

    const listItem = (
      <ListItem
        key={item.id}
        component={item.external ? 'a' : Link}
        href={item.external ? item.href : undefined}
        to={item.external ? undefined : item.href}
        target={item.external ? '_blank' : undefined}
        rel={item.external ? 'noopener noreferrer' : undefined}
        disabled={item.disabled}
        sx={{
          pl: 2 + level * 2,
          py: compact ? 0.5 : 1,
          color: isActive ? 'primary.main' : 'text.primary',
          backgroundColor: isActive ? 'action.selected' : 'transparent',
          '&:hover': {
            backgroundColor: 'action.hover',
          },
        }}
      >
        {showIcons && item.icon && (
          <ListItemIcon sx={{ minWidth: 40 }}>
            {getIcon(item.icon)}
          </ListItemIcon>
        )}
        <ListItemText
          primary={item.label}
          secondary={item.badge ? (
            <Typography variant="caption" color="primary">
              {item.badge}
            </Typography>
          ) : undefined}
          primaryTypographyProps={{
            variant: compact ? 'body2' : 'body1',
            fontWeight: isActive ? 600 : 400,
          }}
        />
        {hasChildren && (
          <IconButton
            size="small"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleExpandItem(item.id);
            }}
          >
            {isExpanded ? <ExpandLess /> : <ExpandMore />}
          </IconButton>
        )}
      </ListItem>
    );

    return (
      <React.Fragment key={item.id}>
        {listItem}
        {hasChildren && (
          <Collapse in={isExpanded} timeout="auto" unmountOnExit>
            <List component="div" disablePadding>
              {item.children!.map(child => renderNavItem(child, level + 1))}
            </List>
          </Collapse>
        )}
      </React.Fragment>
    );
  };

  // Render navigation based on variant
  const renderNavigation = () => {
    switch (navVariant) {
      case 'drawer':
        return (
          <Drawer
            variant="temporary"
            anchor="left"
            open={mobileOpen}
            onClose={handleDrawerToggle}
            ModalProps={{
              keepMounted: true, // Better open performance on mobile
            }}
            sx={{
              display: { xs: 'block', md: 'none' },
              '& .MuiDrawer-paper': {
                boxSizing: 'border-box',
                width: 280,
                backgroundColor: 'background.paper',
              },
            }}
          >
            <Box sx={{ p: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6">
                  {navigation?.branding?.brandName || 'Navigation'}
                </Typography>
                <IconButton onClick={handleDrawerToggle}>
                  <CloseIcon />
                </IconButton>
              </Box>
              <List>
                {primaryNav.map(item => renderNavItem(item))}
                {secondaryNav.length > 0 && (
                  <>
                    <Divider sx={{ my: 1 }} />
                    {secondaryNav.map(item => renderNavItem(item))}
                  </>
                )}
                {contextualNav.length > 0 && (
                  <>
                    <Divider sx={{ my: 1 }} />
                    {contextualNav.map(item => renderNavItem(item))}
                  </>
                )}
              </List>
            </Box>
          </Drawer>
        );

      case 'sidebar':
        return (
          <Box
            sx={{
              width: 280,
              height: '100vh',
              position: 'fixed',
              left: 0,
              top: 0,
              backgroundColor: 'background.paper',
              borderRight: 1,
              borderColor: 'divider',
              display: { xs: 'none', md: 'block' },
              overflow: 'auto',
            }}
          >
            <Box sx={{ p: 2 }}>
              <Typography variant="h6" sx={{ mb: 2 }}>
                {navigation?.branding?.brandName || 'Navigation'}
              </Typography>
              <List>
                {primaryNav.map(item => renderNavItem(item))}
                {secondaryNav.length > 0 && (
                  <>
                    <Divider sx={{ my: 1 }} />
                    {secondaryNav.map(item => renderNavItem(item))}
                  </>
                )}
                {contextualNav.length > 0 && (
                  <>
                    <Divider sx={{ my: 1 }} />
                    {contextualNav.map(item => renderNavItem(item))}
                  </>
                )}
              </List>
            </Box>
          </Box>
        );

      case 'tabs':
        return (
          <Tabs
            value={location.pathname}
            variant="scrollable"
            scrollButtons="auto"
            sx={{
              borderBottom: 1,
              borderColor: 'divider',
              backgroundColor: 'background.paper',
            }}
          >
            {primaryNav.map(item => (
              <Tab
                key={item.id}
                label={item.label}
                value={item.href}
                component={Link}
                to={item.href}
                icon={showIcons && item.icon ? getIcon(item.icon) : undefined}
                iconPosition="start"
              />
            ))}
          </Tabs>
        );

      case 'breadcrumb':
        const pathSegments = location.pathname.split('/').filter(Boolean);
        return (
          <Breadcrumbs sx={{ py: 1 }}>
            <Link to="/" style={{ textDecoration: 'none', color: 'inherit' }}>
              <Typography variant="body2">Home</Typography>
            </Link>
            {pathSegments.map((segment, index) => (
              <Typography key={index} variant="body2" color="text.secondary">
                {segment.charAt(0).toUpperCase() + segment.slice(1)}
              </Typography>
            ))}
          </Breadcrumbs>
        );

      default:
        return null;
    }
  };

  // Render header with navigation
  const renderHeader = () => {
    if (navVariant === 'sidebar') {
      return null; // Sidebar handles its own header
    }

    return (
      <AppBar position="static" elevation={0}>
        <Toolbar>
          {isMobile && (
            <IconButton
              color="inherit"
              aria-label="open drawer"
              edge="start"
              onClick={handleDrawerToggle}
              sx={{ mr: 2 }}
            >
              <MenuIcon />
            </IconButton>
          )}
          
          <Box sx={{ flexGrow: 1, display: 'flex', alignItems: 'center' }}>
            {navigation?.branding?.showBrand && (
              <Typography variant="h6" component="div" sx={{ mr: 2 }}>
                {navigation.branding.brandName}
              </Typography>
            )}
          </Box>

          {/* Theme selector */}
          {availableThemes.length > 1 && (
            <FormControl size="small" sx={{ minWidth: 120, mr: 2 }}>
              <InputLabel>Theme</InputLabel>
              <Select
                value={currentTheme || currentThemeContext}
                label="Theme"
                onChange={(event: SelectChangeEvent) => {
                  const newTheme = event.target.value;
                  if (onThemeChange) {
                    onThemeChange(newTheme);
                  } else {
                    setTheme(newTheme);
                  }
                }}
              >
                {availableThemes.map(themeId => (
                  <MenuItem key={themeId} value={themeId}>
                    {themeId}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          )}

          {/* Verification status */}
          <Tooltip title={verificationStatus.isVerified ? 'Verified' : 'Not Verified'}>
            <IconButton color="inherit">
              {verificationStatus.isVerified ? <WifiIcon /> : <WifiOffIcon />}
            </IconButton>
          </Tooltip>
        </Toolbar>
      </AppBar>
    );
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 2 }}>
        <Typography>Loading navigation...</Typography>
      </Box>
    );
  }

  return (
    <>
      {renderHeader()}
      {renderNavigation()}
    </>
  );
};

export default ModularNavigation;
