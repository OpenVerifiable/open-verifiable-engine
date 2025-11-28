import React, { useState, useEffect, useCallback } from 'react';
import { useC2pa } from '@contentauth/react';
import { selectProducer, generateVerifyUrl } from '../utils/c2pa-helpers';
import {
  Card,
  CardContent,
  Drawer,
  IconButton,
  CircularProgress,
  Typography,
  Box,
  Popover,
  Chip,
  Button,
  Fab,
  Tooltip,
  useTheme,
  alpha,
  Stack,
  Divider,
} from '@mui/material';
import { 
  Clear, 
  OpenInNew, 
  VerifiedUser,
  Warning,
  Info,
  Camera,
  SmartToy,
  Edit,
} from '@mui/icons-material';

// Import Content Credentials logos
import crLogo from '../assets/cr-content-credentials-logo.svg';
import crLogoLight from '../assets/cr-content-credentials-logo-light.svg';
import fullLogo from '../assets/content-credentials-full-logo.svg';
import fullLogoLight from '../assets/content-credentials-full-logo-light.svg';
import { useContentCredentials } from '../contexts/ContentCredentialsContext';

interface ActionInfo { 
  action?: string; 
  digitalSourceType?: string; 
  softwareAgent?: string; 
}

interface ManifestLike {
  title?: string;
  signatureInfo?: { issuer: string; time: string };
  claimGenerator?: string;
  assertions?: { 
    data?: Array<{ 
      label?: string;
      data?: { 
        actions?: ActionInfo[];
        author?: Array<{ name?: string; '@id'?: string }>;
      };
      kind?: string;
    }> 
  };
  ingredients?: Array<{
    title?: string;
    format?: string;
    manifest?: {
      title?: string;
      format?: string;
      claimGenerator?: string;
    };
    metadata?: {
      dateTime?: string;
    } | null;
  }>;
}

interface ProvenanceLike {
  manifestStore?: { activeManifest?: ManifestLike };
  validationStatus?: string;
  error?: { name?: string; message?: string };
}

interface ContentCredentialsViewerProps {
  imageSrc: string;
  isParentHovered?: boolean;
  alwaysVisible?: boolean;
  anchorId?: string;
}

const getDisclosureLabel = (manifest?: ManifestLike): { 
  label: string; 
  icon: React.ReactElement; 
  color: 'primary' | 'secondary' | 'warning' | 'info';
} | undefined => {
  try {
    const firstAction = manifest?.assertions?.data?.[0]?.data?.actions?.[0];
    const digitalSourceType = firstAction?.digitalSourceType;
    const action = firstAction?.action;

    if (digitalSourceType === 'trainedAlgorithmicMedia') {
      return { label: 'AI-generated', icon: <SmartToy />, color: 'warning' };
    }
    if (digitalSourceType === 'compositeWithTrainedAlgorithmicMedia') {
      return { label: 'AI-edited', icon: <Edit />, color: 'warning' };
    }
    if (digitalSourceType === 'digitalCapture') {
      return { label: 'Camera-captured', icon: <Camera />, color: 'primary' };
    }
    if (action === 'c2pa.created' && !digitalSourceType) {
      return { label: 'Created', icon: <Info />, color: 'info' };
    }
  } catch {
    // no-op
  }
  return undefined;
};

const CredentialDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  manifest?: ManifestLike;
  viewMoreUrl: string;
  isInvalid?: boolean;
  isUnavailable?: boolean;
  isLoading?: boolean;
  imageSrc?: string;
}> = ({ 
  open, 
  onClose, 
  manifest, 
  viewMoreUrl, 
  isInvalid, 
  isUnavailable, 
  isLoading, 
  imageSrc 
}) => {
  const theme = useTheme();
  const disclosureInfo = getDisclosureLabel(manifest);

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'Unknown';
    try {
      return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return 'Unknown';
    }
  };

  return (
    <Drawer 
      anchor="right" 
      open={open} 
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: '100%', sm: 420 },
          maxWidth: '100%',
        },
      }}
    >
      <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <Box sx={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between',
          p: 2,
          borderBottom: 1,
          borderColor: 'divider',
        }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box
              component="img"
              src={theme.palette.mode === 'dark' ? fullLogoLight : fullLogo}
              alt="Content Credentials"
              sx={{ height: 28, cursor: 'pointer' }}
              onClick={() => window.open('https://contentcredentials.org/', '_blank')}
            />
          </Box>
          <IconButton onClick={onClose} size="small">
            <Clear />
          </IconButton>
        </Box>

        {/* Content */}
        <Box sx={{ flex: 1, overflow: 'auto', p: 2 }}>
          {isLoading ? (
            <Box sx={{ 
              display: 'flex', 
              flexDirection: 'column', 
              alignItems: 'center', 
              justifyContent: 'center',
              py: 4 
            }}>
              <CircularProgress sx={{ mb: 2 }} />
              <Typography variant="body2" color="text.secondary">
                Loading Content Credentials...
              </Typography>
            </Box>
          ) : (
            <Stack spacing={3}>
              {/* Image Preview */}
              {imageSrc && (
                <Card variant="outlined">
                  <Box sx={{ 
                    width: '100%', 
                    height: 200, 
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: alpha(theme.palette.primary.main, 0.05),
                    overflow: 'hidden',
                  }}>
                    <img 
                      src={imageSrc} 
                      alt="Content preview"
                      style={{ 
                        maxWidth: '100%', 
                        maxHeight: '100%', 
                        objectFit: 'contain',
                      }}
                    />
                  </Box>
                </Card>
              )}

              {/* Disclosure Label */}
              {disclosureInfo && (
                <Chip
                  icon={disclosureInfo.icon}
                  label={disclosureInfo.label}
                  color={disclosureInfo.color}
                  variant="outlined"
                  size="medium"
                  sx={{ alignSelf: 'flex-start' }}
                />
              )}

              {/* Status Messages */}
              {(!manifest && (isInvalid || isUnavailable)) && (
                <Card variant="outlined" sx={{ bgcolor: 'error.light', color: 'error.contrastText' }}>
                  <CardContent>
                    <Typography variant="h6" gutterBottom>
                      {isInvalid ? 'Content Credentials — Invalid' : 'Content Credentials — Unavailable'}
                    </Typography>
                    <Typography variant="body2">
                      {isInvalid
                        ? "Content Credential unavailable or invalid. The content's history can't be confirmed."
                        : 'Content Credentials are temporarily unavailable due to a network issue. Please try again.'}
                    </Typography>
                  </CardContent>
                </Card>
              )}

              {/* Manifest Information */}
              {manifest && (
                <Stack spacing={2}>
                  {manifest.signatureInfo && (
                    <Card variant="outlined">
                      <CardContent>
                        <Typography variant="subtitle2" color="primary" gutterBottom>
                          Issued By
                        </Typography>
                        <Typography variant="body1" sx={{ fontWeight: 500 }}>
                          {manifest.signatureInfo.issuer}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {formatDate(manifest.signatureInfo.time)}
                        </Typography>
                      </CardContent>
                    </Card>
                  )}

                  {manifest.claimGenerator && (
                    <Card variant="outlined">
                      <CardContent>
                        <Typography variant="subtitle2" color="primary" gutterBottom>
                          Created With
                        </Typography>
                        <Typography variant="body1">
                          {manifest.claimGenerator.split(' ')[0]?.replace(/_/g, ' ').replace(/\//g, ' ')}
                        </Typography>
                      </CardContent>
                    </Card>
                  )}

                  {manifest.ingredients && manifest.ingredients.length > 0 && (
                    <Card variant="outlined">
                      <CardContent>
                        <Typography variant="subtitle2" color="primary" gutterBottom>
                          Source Files ({manifest.ingredients.length})
                        </Typography>
                        <Stack spacing={1}>
                          {manifest.ingredients.slice(0, 3).map((ingredient, index) => (
                            <Box key={index} sx={{ 
                              display: 'flex', 
                              alignItems: 'center', 
                              gap: 1,
                              p: 1,
                              borderRadius: 1,
                              bgcolor: alpha(theme.palette.primary.main, 0.05),
                            }}>
                              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                                {ingredient.format || 'Unknown'}
                              </Typography>
                              <Typography variant="body2" color="text.secondary">
                                {ingredient.title || ingredient.manifest?.title || 'Unknown file'}
                              </Typography>
                            </Box>
                          ))}
                          {manifest.ingredients.length > 3 && (
                            <Typography variant="body2" color="text.secondary">
                              +{manifest.ingredients.length - 3} more files
                            </Typography>
                          )}
                        </Stack>
                      </CardContent>
                    </Card>
                  )}
                </Stack>
              )}
            </Stack>
          )}
        </Box>

        {/* Footer */}
        <Box sx={{ 
          p: 2, 
          borderTop: 1, 
          borderColor: 'divider',
          bgcolor: alpha(theme.palette.primary.main, 0.05),
        }}>
          <Button
            variant="contained"
            fullWidth
            startIcon={<OpenInNew />}
            onClick={() => window.open(viewMoreUrl, '_blank')}
            disabled={isLoading}
          >
            Inspect in Verify
          </Button>
        </Box>
      </Box>
    </Drawer>
  );
};

const CredentialPopover: React.FC<{
  anchorEl: HTMLElement | null;
  onClose: () => void;
  onInspect: () => void;
  manifest?: ManifestLike;
  viewMoreUrl: string;
  isInvalid?: boolean;
  isUnavailable?: boolean;
  imageSrc?: string;
  isLoading?: boolean;
  hasNoManifest?: boolean;
}> = ({ 
  anchorEl, 
  onClose, 
  onInspect, 
  manifest, 
  viewMoreUrl, 
  isInvalid, 
  isUnavailable, 
  imageSrc, 
  isLoading, 
  hasNoManifest 
}) => {
  const theme = useTheme();
  const disclosureInfo = getDisclosureLabel(manifest);

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'Unknown';
    try {
      return new Date(dateString).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return 'Unknown';
    }
  };

  return (
    <Popover
      open={Boolean(anchorEl)}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{
        vertical: 'bottom',
        horizontal: 'left',
      }}
      transformOrigin={{
        vertical: 'top',
        horizontal: 'left',
      }}
      PaperProps={{
        sx: { maxWidth: 320, p: 2 }
      }}
    >
      <Stack spacing={2}>
        {/* Header */}
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2 }}>
          {imageSrc && (
            <Box sx={{ 
              width: 60, 
              height: 60, 
              borderRadius: 1, 
              overflow: 'hidden',
              border: 1,
              borderColor: 'divider',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              bgcolor: alpha(theme.palette.primary.main, 0.05),
            }}>
              <img 
                src={imageSrc} 
                alt="Preview"
                style={{ 
                  maxWidth: '100%', 
                  maxHeight: '100%', 
                  objectFit: 'contain',
                }}
              />
            </Box>
          )}
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 0.5 }}>
              Content Credentials
            </Typography>
            
            {isLoading ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <CircularProgress size={16} />
                <Typography variant="body2" color="text.secondary">
                  Loading...
                </Typography>
              </Box>
            ) : hasNoManifest ? (
              <Chip 
                icon={<Warning />} 
                label="No credentials" 
                color="warning" 
                size="small" 
                variant="outlined"
              />
            ) : isInvalid ? (
              <Chip 
                icon={<Warning />} 
                label="Invalid" 
                color="error" 
                size="small" 
                variant="outlined"
              />
            ) : isUnavailable ? (
              <Chip 
                icon={<Warning />} 
                label="Unavailable" 
                color="warning" 
                size="small" 
                variant="outlined"
              />
            ) : disclosureInfo ? (
              <>
                <Chip 
                  icon={disclosureInfo.icon} 
                  label={disclosureInfo.label} 
                  color={disclosureInfo.color} 
                  size="small" 
                  variant="outlined"
                />
                {manifest?.signatureInfo && (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    {manifest.signatureInfo.issuer} • {formatDate(manifest.signatureInfo.time)}
                  </Typography>
                )}
              </>
            ) : (
              <Chip 
                icon={<VerifiedUser />} 
                label="Verified" 
                color="success" 
                size="small" 
                variant="outlined"
              />
            )}
          </Box>
        </Box>

        {/* Actions */}
        <Stack direction="row" spacing={1}>
          <Button
            variant="contained"
            size="small"
            onClick={onInspect}
            disabled={isLoading || hasNoManifest}
            sx={{ flex: 1 }}
          >
            View Details
          </Button>
          <Button
            variant="outlined"
            size="small"
            startIcon={<OpenInNew />}
            onClick={() => window.open(viewMoreUrl, '_blank')}
            disabled={isLoading || hasNoManifest}
            sx={{ flex: 1 }}
          >
            Verify
          </Button>
        </Stack>
      </Stack>
    </Popover>
  );
};

const ContentCredentialsViewer: React.FC<ContentCredentialsViewerProps> = ({ 
  imageSrc, 
  isParentHovered = false, 
  alwaysVisible = false, 
  anchorId 
}) => {
  const theme = useTheme();
  const { addCredential, setCredentialLoaded, state, credentialsEnabled } = useContentCredentials();
  
  const [showCredential, setShowCredential] = useState(false);
  const [popoverAnchor, setPopoverAnchor] = useState<HTMLElement | null>(null);

  // Initialize credential tracking
  useEffect(() => {
    const hasCredential = state.credentials?.findIndex(cred => cred.id === imageSrc) !== -1;
    if (!hasCredential) {
      addCredential({ id: imageSrc, isLoading: true });
    }
  }, [imageSrc, addCredential, state.credentials]);

  // C2PA integration
  const provenance = useC2pa(imageSrc) as unknown as ProvenanceLike;
  const manifest = provenance?.manifestStore?.activeManifest as ManifestLike | undefined;
  const producer: unknown = manifest ? (selectProducer as unknown as (m: unknown) => unknown)(manifest as unknown) : null;
  const viewMoreUrl = generateVerifyUrl(imageSrc);

  // Timeout mechanism to prevent infinite loading
  useEffect(() => {
    const hasCredential = state.credentials?.find(cred => cred.id === imageSrc);
    if (hasCredential?.isLoading) {
      const timeout = setTimeout(() => {
        setCredentialLoaded({
          imageSrc,
          manifest: undefined,
          producer: null,
          viewMoreUrl,
          provenance,
        });
      }, 10000);
      
      return () => clearTimeout(timeout);
    }
  }, [state.credentials, imageSrc, setCredentialLoaded, viewMoreUrl, provenance]);

  // Update credential state when C2PA data loads
  useEffect(() => {
    const credentialLoaded = state.credentials?.find(cred => cred.id === imageSrc && !cred.isLoading);
    const hasCredential = state.credentials?.find(cred => cred.id === imageSrc);
    
    if (manifest && !credentialLoaded) {
      setCredentialLoaded({
        imageSrc,
        manifest, 
        producer,
        viewMoreUrl,
        provenance,
      });
    } else if ((provenance?.error || !manifest) && hasCredential?.isLoading) {
      setCredentialLoaded({
        imageSrc,
        manifest: undefined, 
        producer: null,
        viewMoreUrl,
        provenance,
      });
    }
  }, [manifest, imageSrc, provenance, producer, viewMoreUrl, setCredentialLoaded, state.credentials]);

  // Determine status
  const isLoading = state.credentials?.find(cred => cred.id === imageSrc)?.isLoading || false;
  const isInvalid = Boolean(provenance?.error || provenance?.validationStatus === 'invalid');
  const isUnavailable = provenance?.error?.name === 'NetworkError' || provenance?.error?.message?.toLowerCase?.().includes('network');
  const hasNoManifest = !manifest && !isInvalid && !isUnavailable;
  const disclosureInfo = getDisclosureLabel(manifest);

  // Event handlers
  const handleIconClick = useCallback((event: React.MouseEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setPopoverAnchor(event.currentTarget);
  }, []);

  const handlePopoverClose = useCallback(() => {
    setPopoverAnchor(null);
  }, []);

  const handleInspect = useCallback(() => {
    setPopoverAnchor(null);
    setShowCredential(true);
  }, []);

  if (!credentialsEnabled) return null;

  // Determine icon and color
  let icon: React.ReactElement;
  let color: 'primary' | 'secondary' | 'warning' | 'error' | 'info' | 'success' = 'primary';
  
  if (isLoading) {
    icon = <CircularProgress size={16} />;
  } else if (hasNoManifest) {
    icon = <Warning />;
    color = 'warning';
  } else if (isInvalid) {
    icon = <Warning />;
    color = 'error';
  } else if (disclosureInfo) {
    icon = disclosureInfo.icon;
    color = disclosureInfo.color;
  } else {
    // Use the official Content Credentials logo
    icon = (
      <Box
        component="img"
        src={theme.palette.mode === 'dark' ? crLogoLight : crLogo}
        alt="Content Credentials"
        sx={{ width: 16, height: 16 }}
      />
    );
    color = 'primary';
  }

  const shouldShow = showCredential || isParentHovered || alwaysVisible;

  return (
    <>
      <Tooltip 
        title={`Content Credentials ${disclosureInfo ? `— ${disclosureInfo.label}` : ''}`}
        placement="left"
      >
        <Fab
          size="small"
          color={color}
          onClick={handleIconClick}
          sx={{
            position: 'absolute',
            top: 8,
            right: 8,
            width: 32,
            height: 32,
            minHeight: 32,
            opacity: shouldShow ? 1 : 0,
            transition: theme.transitions.create(['opacity'], {
              duration: theme.transitions.duration.short,
            }),
            '&:hover': { opacity: 1 },
            boxShadow: theme.shadows[2],
          }}
          id={anchorId || `cc-icon-${btoa(imageSrc).replace(/=/g,'')}`}
        >
          {icon}
        </Fab>
      </Tooltip>

      <CredentialPopover
        anchorEl={popoverAnchor}
        onClose={handlePopoverClose}
        onInspect={handleInspect}
        manifest={manifest}
        viewMoreUrl={viewMoreUrl}
        isInvalid={isInvalid}
        isUnavailable={isUnavailable}
        imageSrc={imageSrc}
        isLoading={isLoading}
        hasNoManifest={hasNoManifest}
      />

      <CredentialDrawer
        open={showCredential}
        onClose={() => setShowCredential(false)}
        manifest={manifest}
        viewMoreUrl={viewMoreUrl}
        isInvalid={isInvalid}
        isUnavailable={isUnavailable}
        isLoading={isLoading}
        imageSrc={imageSrc}
      />
    </>
  );
};

// Wrapper component that provides hover state and renders the image
export const ContentCredentialsViewerWithHover: React.FC<ContentCredentialsViewerProps & {
  imageStyle?: React.CSSProperties;
  imageClassName?: string;
  imageAlt?: string;
  imageTitle?: string;
  onClick?: () => void;
  id?: string;
  children?: React.ReactNode;
}> = ({ 
  imageSrc, 
  imageStyle, 
  imageClassName, 
  imageAlt = "Content", 
  imageTitle,
  onClick,
  id,
  children,
  ...props 
}) => {
  const [isParentHovered, setIsParentHovered] = useState(false);

  return (
    <Box 
      id={id}
      onMouseEnter={() => setIsParentHovered(true)} 
      onMouseLeave={() => setIsParentHovered(false)}
      sx={{ 
        position: 'relative', 
        display: 'inline-block',
        overflow: 'visible'
      }}
    >
      {children || (
        <Box
          component="img"
          src={imageSrc} 
          alt={imageAlt}
          title={imageTitle}
          sx={imageStyle}
          className={imageClassName}
          onClick={onClick}
        />
      )}
      <ContentCredentialsViewer {...props} imageSrc={imageSrc} isParentHovered={isParentHovered} />
    </Box>
  );
};

export default ContentCredentialsViewer;
