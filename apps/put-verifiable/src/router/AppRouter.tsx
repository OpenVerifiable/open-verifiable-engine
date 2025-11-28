import React, { useState, useEffect, useCallback } from 'react';
import { Routes, Route } from 'react-router-dom';
import { Box, Typography, CircularProgress, Alert } from '@mui/material';

import { ComponentRegistryRenderer } from '../components/ComponentRegistry';
import { useVerification } from '../components/VerificationProvider';
import { loadSnapshot, resolveContent } from '../utils/snapshotLoader';
import { BuilderPage } from '../pages/BuilderPage';
import { OCADemo } from '../pages/OCADemo';
import { SelfVerification } from '../pages/SelfVerification';

export const AppRouter: React.FC = () => {
  const [snapshot, setSnapshot] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [routes, setRoutes] = useState<any[]>([]);
  
  // const location = useLocation();
  // const navigate = useNavigate();
  const { verifyContent } = useVerification();

  // Load snapshot and routes on mount
  useEffect(() => {
    loadSnapshotData();
  }, []);

  const loadSnapshotData = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Load the snapshot
      const snapshotData = await loadSnapshot();
      setSnapshot(snapshotData);
      
      // Extract routes from snapshot
      const snapshotRoutes = snapshotData?.routes || [];
      setRoutes(snapshotRoutes);
      
      // Verify snapshot integrity
      const isValid = await verifyContent(snapshotData);
      if (!isValid) {
        setError('Snapshot verification failed. Content may have been tampered with.');
      }
      
    } catch (err) {
      console.error('Failed to load snapshot:', err);
      setError(err instanceof Error ? err.message : 'Failed to load snapshot');
    } finally {
      setLoading(false);
    }
  };

  // Find matching route for current path
  // const findMatchingRoute = (pathname: string) => {
  //   return routes.find(route => {
  //     // Simple path matching - could be enhanced with more sophisticated routing
  //     return route.path === pathname || route.path === pathname.replace(/\/$/, '');
  //   });
  // };

  if (loading) {
    return (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 400,
          gap: 2,
        }}
      >
        <CircularProgress />
        <Typography variant="body1" color="text.secondary">
          Loading verifiable content...
        </Typography>
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ mb: 2 }}>
        {error}
      </Alert>
    );
  }

  if (!snapshot || routes.length === 0) {
    return (
      <Alert severity="warning">
        No routes found in snapshot. Please ensure the snapshot contains valid route definitions.
      </Alert>
    );
  }

  return (
    <Routes>
      <Route
        path="/builder"
        element={<BuilderPage />}
      />
      <Route
        path="/oca-demo"
        element={<OCADemo />}
      />
      <Route
        path="/self-verification"
        element={<SelfVerification />}
      />
      {routes.map((route: any) => (
        <Route
          key={route.path}
          path={route.path}
          element={<RouteRenderer route={route} />}
        />
      ))}
      
      {/* Catch-all route for unmatched paths */}
      <Route
        path="*"
        element={<NotFoundPage />}
      />
    </Routes>
  );
};

interface RouteRendererProps {
  route: any;
}

const RouteRenderer: React.FC<RouteRendererProps> = ({ route }) => {
  const [content, setContent] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRouteContent = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      const contentData = await resolveContent(route.contentRef);
      setContent(contentData);
      
    } catch (err) {
      console.error('Failed to load route content:', err);
      setError(err instanceof Error ? err.message : 'Failed to load content');
    } finally {
      setLoading(false);
    }
  }, [route.contentRef]);

  useEffect(() => {
    loadRouteContent();
  }, [loadRouteContent]);

  if (loading) {
    return (
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: 200,
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error">
        {error}
      </Alert>
    );
  }

  if (!content) {
    return (
      <Alert severity="warning">
        No content found for this route.
      </Alert>
    );
  }

  return (
    <ComponentRegistryRenderer
      schemaType={route.type}
      schema={content.schema}
      uiSchema={content.uiSchema}
      data={content.data}
      contentRef={route.contentRef}
      readOnly={true}
    />
  );
};

const NotFoundPage: React.FC = () => {
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 400,
        gap: 2,
      }}
    >
      <Typography variant="h4" component="h1">
        404 - Page Not Found
      </Typography>
      <Typography variant="body1" color="text.secondary">
        The requested page could not be found in the verifiable snapshot.
      </Typography>
    </Box>
  );
};
