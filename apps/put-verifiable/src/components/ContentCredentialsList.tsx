import React, { useState, useEffect } from 'react';
import {
  Fab,
  Drawer,
  Box,
  Typography,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Avatar,
  IconButton,
  Switch,
  FormControlLabel,
  Divider,
  Chip,
  Stack,
  useTheme,
  alpha,
  Badge,
} from '@mui/material';
import {
  VerifiedUser,
  Close,
  Warning,
  SmartToy,
  Camera,
  Edit,
  Info,
  OpenInNew,
} from '@mui/icons-material';

// Import Content Credentials logos
import crLogo from '../assets/cr-content-credentials-logo.svg';
import crLogoLight from '../assets/cr-content-credentials-logo-light.svg';
import fullLogo from '../assets/content-credentials-full-logo.svg';
import fullLogoLight from '../assets/content-credentials-full-logo-light.svg';
import { useContentCredentials } from '../contexts/ContentCredentialsContext';
// Removed accessible theme hook

const ContentCredentialsList: React.FC = () => {
  const theme = useTheme();
  // Use MUI theme directly
  const { state, credentialsEnabled, setCredentialsEnabled } = useContentCredentials();
  const [isOpen, setIsOpen] = useState(false);

  // Count valid credentials
  const credentialCount = state.credentials?.filter(cred => !cred.isLoading).length || 0;

  // Auto-discover credentials on page
  useEffect(() => {
    if (!credentialsEnabled) return;

    const interval = setInterval(() => {
      // This would normally scan the DOM for images, but since we're using our components,
      // the credentials are automatically tracked
    }, 2000);

    return () => clearInterval(interval);
  }, [credentialsEnabled]);

  const getCredentialIcon = (credential: any) => {
    if (credential.isLoading) {
      return (
        <Box
          component="img"
          src={theme.palette.mode === 'dark' ? crLogoLight : crLogo}
          alt="Content Credentials"
          sx={{ width: 20, height: 20, opacity: 0.5 }}
        />
      );
    }
    
    // Use the official Content Credentials logo
    return (
      <Box
        component="img"
        src={theme.palette.mode === 'dark' ? crLogoLight : crLogo}
        alt="Content Credentials"
        sx={{ width: 20, height: 20 }}
      />
    );
  };

  const getCredentialStatus = (credential: any) => {
    if (credential.isLoading) {
      return <Chip label="Loading..." size="small" variant="outlined" />;
    }
    
    if (credential.manifest) {
      return <Chip label="Verified" color="success" size="small" />;
    }
    
    return <Chip label="No credentials" color="warning" size="small" variant="outlined" />;
  };

  const handleCredentialClick = (credential: any) => {
    // Scroll to the image element
    const element = document.getElementById(credential.id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setIsOpen(false);
    }
  };

  if (!credentialsEnabled) return null;

  return (
    <>
      {/* Floating Action Button */}
      <Badge 
        badgeContent={credentialCount} 
        sx={{
          position: 'fixed',
          bottom: 24,
          right: 24,
          zIndex: theme.zIndex.fab,
          '& .MuiBadge-badge': {
            backgroundColor: theme.palette.error.main,
            color: theme.palette.background.default,
            fontWeight: 'bold',
            minWidth: 20,
            height: 20,
            fontSize: '0.75rem',
          }
        }}
      >
        <Fab
          onClick={() => setIsOpen(true)}
          sx={{
            backgroundColor: theme.palette.primary.main,
            color: theme.palette.background.default,
            boxShadow: theme.shadows[6],
            '&:hover': {
              backgroundColor: theme.palette.primary.main,
              opacity: 0.9,
              boxShadow: theme.shadows[8],
            }
          }}
        >
          <Box
            component="img"
            src={theme.palette.mode === 'dark' ? crLogoLight : crLogo}
            alt="Content Credentials"
            sx={{ width: 24, height: 24 }}
          />
        </Fab>
      </Badge>

      {/* Drawer */}
      <Drawer
        anchor="right"
        open={isOpen}
        onClose={() => setIsOpen(false)}
        PaperProps={{
          sx: {
            width: { xs: '100%', sm: 400 },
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
            bgcolor: alpha(theme.palette.primary.main, 0.05),
          }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Box
                component="img"
                src={theme.palette.mode === 'dark' ? fullLogoLight : fullLogo}
                alt="Content Credentials"
                sx={{ height: 24, cursor: 'pointer' }}
                onClick={() => window.open('https://contentcredentials.org/', '_blank')}
              />
            </Box>
            <IconButton onClick={() => setIsOpen(false)} size="small">
              <Close />
            </IconButton>
          </Box>

          {/* Controls */}
          <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
            <FormControlLabel
              control={
                <Switch
                  checked={credentialsEnabled}
                  onChange={(e) => setCredentialsEnabled(e.target.checked)}
                  color="primary"
                />
              }
              label="Enable Content Credentials"
            />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Show content authenticity information for images on this page
            </Typography>
          </Box>

          {/* Content */}
          <Box sx={{ flex: 1, overflow: 'auto' }}>
            {!credentialsEnabled ? (
              <Box sx={{ p: 3, textAlign: 'center' }}>
                <Warning color="warning" sx={{ fontSize: 48, mb: 2 }} />
                <Typography variant="h6" gutterBottom>
                  Content Credentials Disabled
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Enable content credentials to see authenticity information for images.
                </Typography>
              </Box>
            ) : state.credentials && state.credentials.length > 0 ? (
              <List>
                {state.credentials.map((credential, index) => {
                  // Try to get image element to show preview
                  const imgElement = document.querySelector(`img[src="${credential.id}"]`) as HTMLImageElement;
                  
                  return (
                    <React.Fragment key={credential.id}>
                      <ListItem
                        button
                        onClick={() => handleCredentialClick(credential)}
                        sx={{
                          py: 2,
                          '&:hover': {
                            bgcolor: alpha(theme.palette.primary.main, 0.05),
                          }
                        }}
                      >
                        <ListItemAvatar>
                          <Avatar
                            variant="rounded"
                            sx={{
                              width: 56,
                              height: 56,
                              bgcolor: alpha(theme.palette.primary.main, 0.1),
                              border: 1,
                              borderColor: 'divider',
                            }}
                          >
                            {imgElement ? (
                              <Box
                                component="img"
                                src={credential.id}
                                alt="Preview"
                                sx={{
                                  width: '100%',
                                  height: '100%',
                                  objectFit: 'cover',
                                }}
                              />
                            ) : (
                              getCredentialIcon(credential)
                            )}
                          </Avatar>
                        </ListItemAvatar>
                        <ListItemText
                          primary={
                            <Stack direction="row" alignItems="center" spacing={1}>
                              <Typography variant="body1" noWrap>
                                {credential.manifest?.title || 'Image'}
                              </Typography>
                              {getCredentialStatus(credential)}
                            </Stack>
                          }
                          secondary={
                            <Typography variant="body2" color="text.secondary" noWrap>
                              {credential.manifest?.signatureInfo?.issuer || 'Unknown source'}
                            </Typography>
                          }
                        />
                        {credential.viewMoreUrl && (
                          <IconButton
                            size="small"
                            onClick={(e) => {
                              e.stopPropagation();
                              window.open(credential.viewMoreUrl, '_blank');
                            }}
                            sx={{ ml: 1 }}
                          >
                            <OpenInNew fontSize="small" />
                          </IconButton>
                        )}
                      </ListItem>
                      {index < state.credentials.length - 1 && <Divider />}
                    </React.Fragment>
                  );
                })}
              </List>
            ) : (
              <Box sx={{ p: 3, textAlign: 'center' }}>
                <Info color="info" sx={{ fontSize: 48, mb: 2 }} />
                <Typography variant="h6" gutterBottom>
                  No Content Credentials Found
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  No images with content credentials detected on this page.
                </Typography>
              </Box>
            )}
          </Box>

          {/* Footer */}
          <Box sx={{
            p: 2,
            borderTop: 1,
            borderColor: 'divider',
            bgcolor: alpha(theme.palette.primary.main, 0.05),
          }}>
            <Typography variant="body2" color="text.secondary" align="center">
              Learn more about{' '}
              <Box
                component="a"
                href="https://contentcredentials.org/"
                target="_blank"
                rel="noopener noreferrer"
                sx={{ color: 'primary.main', textDecoration: 'none' }}
              >
                Content Credentials
              </Box>
            </Typography>
          </Box>
        </Box>
      </Drawer>
    </>
  );
};

export default ContentCredentialsList;
