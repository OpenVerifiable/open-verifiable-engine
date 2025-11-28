import React, { useState, useEffect } from 'react';
import { Box, Skeleton, Tooltip, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import { getSharedResolver } from '../utils/resolver';
import { useTheme } from '../contexts/ThemeContext';

interface VerifiableLogoProps {
  /** Whether to show the logo as a link to home */
  linkToHome?: boolean;
  /** Custom height for the logo */
  height?: number | string;
  /** Custom width for the logo */
  width?: number | string;
  /** Alt text for accessibility */
  alt?: string;
  /** Additional styling */
  sx?: any;
  /** Whether to show as text fallback when logo fails */
  showTextFallback?: boolean;
  /** Text fallback content */
  textFallback?: string;
  /** Whether to use compact mode (smaller, no text) */
  compact?: boolean;
  /** Navigation variant for theme-specific styling */
  navVariant?: 'header' | 'sidebar' | 'drawer' | 'floating' | 'tabs' | 'breadcrumb' | 'multiselect';
}

/**
 * VerifiableLogo component that loads the logo from a DLR (Decentralized Linked Resource)
 * The logo URL is determined by the current theme's header.logoUrl property, ensuring
 * theme-specific logos are displayed. Falls back to a default logo if no theme logo is specified.
 */
export const VerifiableLogo: React.FC<VerifiableLogoProps> = ({
  linkToHome = true,
  height = 40,
  width = 'auto',
  alt = 'OpenVerifiable Logo',
  sx = {},
  showTextFallback = true,
  textFallback = 'OpenVerifiable',
  compact = false,
  navVariant = 'header',
}) => {
  const { currentTheme } = useTheme();
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadLogo = async () => {
      try {
        setLoading(true);
        setError(null);
        
        // Get logo URL from current theme, fallback to default if not available
        const themeLogoUrl = currentTheme?.header?.logoUrl || 'did:cheqd:testnet:asset-registry#openverifiable-logo';
        
        // Use the shared resolver to load the logo from DLR
        const resolver = getSharedResolver();
        const logoResource = await resolver.resolve(themeLogoUrl);
        
        if (logoResource.data && typeof logoResource.data === 'string') {
          setLogoUrl(logoResource.data);
        } else {
          throw new Error('Invalid logo data received from DLR');
        }
      } catch (err) {
        console.error('Failed to load logo from DLR:', err);
        setError(err instanceof Error ? err.message : 'Failed to load logo');
      } finally {
        setLoading(false);
      }
    };

    // Only load logo if we have a theme or if we're using the fallback
    if (currentTheme || !currentTheme) {
      loadLogo();
    }
  }, [currentTheme]);

  // Get theme-specific styling based on navigation variant
  const getVariantStyles = () => {
    const baseStyles = {
      display: 'flex',
      alignItems: 'center',
      height,
      width,
      ...sx,
    };

    switch (navVariant) {
      case 'sidebar':
        return {
          ...baseStyles,
          height: compact ? 32 : height,
          flexDirection: 'column',
          gap: 0.5,
        };
      case 'floating':
        return {
          ...baseStyles,
          height: compact ? 24 : 32,
          width: compact ? 24 : 'auto',
        };
      case 'drawer':
        return {
          ...baseStyles,
          height: compact ? 36 : height,
        };
      case 'tabs':
        return {
          ...baseStyles,
          height: compact ? 32 : height,
        };
      default:
        return baseStyles;
    }
  };

  const logoElement = (
    <Box sx={getVariantStyles()}>
      {loading ? (
        <Skeleton 
          variant="rectangular" 
          width={typeof width === 'number' ? width : (compact ? 80 : 120)} 
          height={typeof height === 'number' ? height : (compact ? 24 : 40)}
          sx={{ borderRadius: 1 }}
        />
      ) : error || !logoUrl ? (
        showTextFallback ? (
          <Tooltip title={error ? `Logo verification failed: ${error}` : 'Using text fallback'}>
            <Typography
              variant={compact ? 'body2' : 'h6'}
              sx={{
                color: error ? 'error.main' : 'primary.main',
                fontWeight: 'bold',
                display: 'flex',
                alignItems: 'center',
                gap: 0.5,
                fontSize: compact ? '0.875rem' : undefined,
              }}
            >
              {textFallback}
              {error && (
                <Typography variant="caption" color="error.main" sx={{ fontSize: '0.75rem' }}>
                  ⚠️
                </Typography>
              )}
            </Typography>
          </Tooltip>
        ) : (
          <Box sx={{ width: compact ? 24 : 40, height: compact ? 24 : 40 }} />
        )
      ) : (
        <Tooltip title="Logo verified from DLR">
          <Box
            component="img"
            src={logoUrl}
            alt={alt}
            sx={{
              height: '100%',
              width: 'auto',
              maxWidth: '100%',
              objectFit: 'contain',
            }}
          />
        </Tooltip>
      )}
    </Box>
  );

  if (linkToHome && !loading && !error) {
    return (
      <Box
        component={Link}
        to="/"
        sx={{
          textDecoration: 'none',
          '&:hover': {
            opacity: 0.8,
          },
        }}
      >
        {logoElement}
      </Box>
    );
  }

  return logoElement;
};

export default VerifiableLogo;
