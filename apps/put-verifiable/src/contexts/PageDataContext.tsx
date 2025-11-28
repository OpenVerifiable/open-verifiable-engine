import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { resolveContent } from '../utils/snapshotLoader';

interface PageData {
  contentRef: string;
  data: any;
  loading: boolean;
  error: string | null;
}

interface PageDataContextType {
  pageData: PageData | null;
  refreshPageData: () => Promise<void>;
}

const PageDataContext = createContext<PageDataContextType | undefined>(undefined);

interface PageDataProviderProps {
  children: ReactNode;
  routes: any[];
}

export const PageDataProvider: React.FC<PageDataProviderProps> = ({ children, routes }) => {
  const [pageData, setPageData] = useState<PageData | null>(null);
  const location = useLocation();

  const loadPageData = async (pathname: string) => {
    try {
      setPageData(prev => prev ? { ...prev, loading: true, error: null } : null);
      
      // Find the route that matches the current path
      const matchingRoute = routes.find(route => {
        return route.path === pathname || route.path === pathname.replace(/\/$/, '');
      });

      if (!matchingRoute) {
        setPageData({
          contentRef: '',
          data: null,
          loading: false,
          error: 'No matching route found'
        });
        return;
      }

      // Load the content for this route
      const contentData = await resolveContent(matchingRoute.contentRef);
      
      setPageData({
        contentRef: matchingRoute.contentRef,
        data: contentData,
        loading: false,
        error: null
      });
    } catch (error) {
      console.error('Failed to load page data:', error);
      setPageData({
        contentRef: '',
        data: null,
        loading: false,
        error: error instanceof Error ? error.message : 'Failed to load page data'
      });
    }
  };

  const refreshPageData = async () => {
    await loadPageData(location.pathname);
  };

  useEffect(() => {
    loadPageData(location.pathname);
  }, [location.pathname, routes]);

  return (
    <PageDataContext.Provider value={{ pageData, refreshPageData }}>
      {children}
    </PageDataContext.Provider>
  );
};

export const usePageData = (): PageDataContextType => {
  const context = useContext(PageDataContext);
  if (context === undefined) {
    throw new Error('usePageData must be used within a PageDataProvider');
  }
  return context;
};
