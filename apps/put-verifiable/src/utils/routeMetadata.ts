/**
 * Centralized route metadata system
 * Provides labels, icons, and other metadata for routes
 */

import React from 'react';
import {
  Home as HomeIcon,
  Info as InfoIcon,
  Storage as StorageIcon,
  Group as GroupIcon,
  Code as CodeIcon,
  Security as SecurityIcon,
  Build as BuildIcon,
  Article as ArticleIcon,
  Settings as SettingsIcon,
  Public as PublicIcon,
} from '@mui/icons-material';

export interface RouteMetadata {
  label: string;
  icon: React.ReactNode;
  description?: string;
  category?: string;
  order?: number;
}

// Default route metadata mapping
const DEFAULT_ROUTE_METADATA: Record<string, RouteMetadata> = {
  '/': { 
    label: 'Home', 
    icon: React.createElement(HomeIcon), 
    description: 'Home page',
    category: 'main',
    order: 1
  },
  '/about': { 
    label: 'About', 
    icon: React.createElement(InfoIcon), 
    description: 'About us',
    category: 'main',
    order: 2
  },
  '/schema-registry': { 
    label: 'Schema Registry', 
    icon: React.createElement(StorageIcon), 
    description: 'Browse and manage schemas',
    category: 'registry',
    order: 3
  },
  '/content-registry': { 
    label: 'Content Registry', 
    icon: React.createElement(StorageIcon), 
    description: 'Browse and manage content',
    category: 'registry',
    order: 4
  },
  '/community': { 
    label: 'Community', 
    icon: React.createElement(GroupIcon), 
    description: 'Community resources',
    category: 'main',
    order: 5
  },
  '/developer-frameworks': { 
    label: 'Developer Frameworks', 
    icon: React.createElement(CodeIcon), 
    description: 'Development tools and frameworks',
    category: 'development',
    order: 6
  },
  '/c2pa-cawg': { 
    label: 'C2PA CAWG', 
    icon: React.createElement(SecurityIcon), 
    description: 'C2PA Content Authenticity Working Group',
    category: 'development',
    order: 7
  },
  '/builder': { 
    label: 'Builder', 
    icon: React.createElement(BuildIcon), 
    description: 'Content builder tool',
    category: 'tools',
    order: 8
  },
};

// Icon mapping by route type or content type
const ICON_BY_TYPE: Record<string, React.ReactNode> = {
  'WebPage': React.createElement(PublicIcon),
  'AboutPage': React.createElement(InfoIcon),
  'CollectionPage': React.createElement(StorageIcon),
  'HomePage': React.createElement(HomeIcon),
  'ContactPage': React.createElement(GroupIcon),
  'DocumentationPage': React.createElement(ArticleIcon),
  'SettingsPage': React.createElement(SettingsIcon),
  'ToolPage': React.createElement(BuildIcon),
  'SecurityPage': React.createElement(SecurityIcon),
  'DevelopmentPage': React.createElement(CodeIcon),
};

/**
 * Generate a label from a route path
 */
export function generateLabelFromPath(path: string): string {
  if (path === '/') return 'Home';
  
  // Remove leading slash and split by path segments
  const segments = path.replace(/^\//, '').split('/');
  
  // Capitalize each segment and join with spaces
  return segments
    .map(segment => 
      segment
        .split('-')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ')
    )
    .join(' / ');
}

/**
 * Get icon for a route based on type or path
 */
export function getIconForRoute(route: any): React.ReactNode {
  // First try to get icon by route type
  if (route.type && ICON_BY_TYPE[route.type]) {
    return ICON_BY_TYPE[route.type];
  }
  
  // Then try to get icon by contentRef pattern
  if (route.contentRef) {
    const contentRef = route.contentRef.toLowerCase();
    if (contentRef.includes('home')) return React.createElement(HomeIcon);
    if (contentRef.includes('about')) return React.createElement(InfoIcon);
    if (contentRef.includes('schema')) return React.createElement(StorageIcon);
    if (contentRef.includes('content')) return React.createElement(StorageIcon);
    if (contentRef.includes('community')) return React.createElement(GroupIcon);
    if (contentRef.includes('developer')) return React.createElement(CodeIcon);
    if (contentRef.includes('c2pa')) return React.createElement(SecurityIcon);
    if (contentRef.includes('builder')) return React.createElement(BuildIcon);
  }
  
  // Fallback to path-based icon selection
  const path = route.path.toLowerCase();
  if (path === '/') return React.createElement(HomeIcon);
  if (path.includes('about')) return React.createElement(InfoIcon);
  if (path.includes('schema') || path.includes('registry')) return React.createElement(StorageIcon);
  if (path.includes('community')) return React.createElement(GroupIcon);
  if (path.includes('developer') || path.includes('framework')) return React.createElement(CodeIcon);
  if (path.includes('c2pa') || path.includes('security')) return React.createElement(SecurityIcon);
  if (path.includes('builder') || path.includes('tool')) return React.createElement(BuildIcon);
  
  // Default icon
  return React.createElement(PublicIcon);
}

/**
 * Get metadata for a route
 */
export function getRouteMetadata(route: any): RouteMetadata {
  const path = route.path;
  
  // Check if we have explicit metadata for this path
  if (DEFAULT_ROUTE_METADATA[path]) {
    return DEFAULT_ROUTE_METADATA[path];
  }
  
  // Generate metadata dynamically
  return {
    label: generateLabelFromPath(path),
    icon: getIconForRoute(route),
    description: route.type || 'Page',
    category: 'main',
    order: 999, // Default to end of list
  };
}

/**
 * Get all route metadata for a list of routes
 */
export function getAllRouteMetadata(routes: any[]): Array<{ route: any; metadata: RouteMetadata }> {
  return routes
    .map(route => ({
      route,
      metadata: getRouteMetadata(route)
    }))
    .sort((a, b) => (a.metadata.order || 999) - (b.metadata.order || 999));
}

/**
 * Add or update route metadata
 */
export function setRouteMetadata(path: string, metadata: Partial<RouteMetadata>): void {
  if (DEFAULT_ROUTE_METADATA[path]) {
    DEFAULT_ROUTE_METADATA[path] = { ...DEFAULT_ROUTE_METADATA[path], ...metadata };
  } else {
    DEFAULT_ROUTE_METADATA[path] = {
      label: generateLabelFromPath(path),
      icon: React.createElement(PublicIcon),
      category: 'main',
      order: 999,
      ...metadata
    };
  }
}

/**
 * Get routes grouped by category
 */
export function getRoutesByCategory(routes: any[]): Record<string, Array<{ route: any; metadata: RouteMetadata }>> {
  const grouped: Record<string, Array<{ route: any; metadata: RouteMetadata }>> = {};
  
  getAllRouteMetadata(routes).forEach(({ route, metadata }) => {
    const category = metadata.category || 'main';
    if (!grouped[category]) {
      grouped[category] = [];
    }
    grouped[category].push({ route, metadata });
  });
  
  return grouped;
}
