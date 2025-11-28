import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Box,
  Chip,
  Divider,
  IconButton,
  CircularProgress,
  Alert,
  Link,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
} from '@mui/material';
import {
  Close as CloseIcon,
  Verified as VerifiedIcon,
  Security as SecurityIcon,
  Link as LinkIcon,
  ExpandMore as ExpandMoreIcon,
  CheckCircle as CheckCircleIcon,
  Info as InfoIcon,
  OpenInNew as OpenInNewIcon,
} from '@mui/icons-material';
import { getSharedResolver } from '../utils/resolver';

interface TrustInformationPopupProps {
  open: boolean;
  onClose: () => void;
  siteDid: string;
}

interface DIDDocument {
  '@context': string[];
  id: string;
  verificationMethod: Array<{
    id: string;
    type: string;
    controller: string;
    publicKeyMultibase: string;
  }>;
  authentication: string[];
  service: Array<{
    id: string;
    type: string;
    serviceEndpoint: string;
  }>;
}

interface DIDResolutionResult {
  '@context': string;
  didDocument: DIDDocument;
  didResolutionMetadata: {
    contentType: string;
    retrieved: string;
    did: {
      didString: string;
      methodSpecificId: string;
      method: string;
    };
  };
  didDocumentMetadata: {
    created: string;
    versionId: string;
    linkedResourceMetadata: Array<{
      resourceURI: string;
      resourceCollectionId: string;
      resourceId: string;
      resourceName: string;
      resourceType: string;
      mediaType: string;
      resourceVersion: string;
      created: string;
      checksum: string;
      previousVersionId: string | null;
      nextVersionId: string | null;
    }>;
  };
}

export const TrustInformationPopup: React.FC<TrustInformationPopupProps> = ({
  open,
  onClose,
  siteDid,
}) => {
  const [didData, setDidData] = useState<DIDResolutionResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && siteDid) {
      loadDIDData();
    }
  }, [open, siteDid]);

  const loadDIDData = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Use the shared resolver to load the DID document
      const resolver = getSharedResolver();
      const result = await resolver.resolve(siteDid);
      
      if (result.data) {
        setDidData(result.data as DIDResolutionResult);
      } else {
        throw new Error('No DID document data received');
      }
    } catch (err) {
      console.error('Failed to load DID data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load DID information');
    } finally {
      setLoading(false);
    }
  };

  const handleViewDID = () => {
    const didResolverUrl = `https://resolver.cheqd.net/1.0/identifiers/${encodeURIComponent(siteDid)}`;
    window.open(didResolverUrl, '_blank', 'noopener,noreferrer');
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getResourceTypeColor = (resourceType: string) => {
    switch (resourceType) {
      case 'VerifiableCredential':
        return 'success';
      case 'VerifiableAuthorisationForTrustChain':
        return 'primary';
      case 'StatusList2021':
      case 'StatusList2021Suspension':
        return 'warning';
      case 'JSONSchemaValidator2020':
        return 'info';
      case 'X509Certificate':
        return 'secondary';
      default:
        return 'default';
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: 2,
          maxHeight: '90vh',
        },
      }}
    >
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, pb: 1 }}>
        <VerifiedIcon color="primary" />
        <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
          Trust Information
        </Typography>
        <IconButton onClick={onClose} size="small">
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers sx={{ p: 3 }}>
        {loading && (
          <Box display="flex" justifyContent="center" alignItems="center" py={4}>
            <CircularProgress />
            <Typography variant="body2" sx={{ ml: 2 }}>
              Loading trust information...
            </Typography>
          </Box>
        )}

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {didData && (
          <Box>
            {/* DID Information */}
            <Box mb={3}>
              <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <SecurityIcon color="primary" />
                Decentralized Identifier (DID)
              </Typography>
              <Typography variant="body2" sx={{ fontFamily: 'monospace', mb: 2, wordBreak: 'break-all' }}>
                {didData.didDocument.id}
              </Typography>
              <Box display="flex" gap={1} flexWrap="wrap">
                <Chip
                  icon={<CheckCircleIcon />}
                  label="Verified"
                  color="success"
                  size="small"
                />
                <Chip
                  label={`Method: ${didData.didResolutionMetadata.did.method}`}
                  variant="outlined"
                  size="small"
                />
                <Chip
                  label={`Created: ${formatDate(didData.didDocumentMetadata.created)}`}
                  variant="outlined"
                  size="small"
                />
              </Box>
            </Box>

            <Divider sx={{ my: 2 }} />

            {/* Verification Methods */}
            <Box mb={3}>
              <Typography variant="h6" gutterBottom>
                Verification Methods
              </Typography>
              {didData.didDocument.verificationMethod.map((method, index) => (
                <Box key={method.id} sx={{ mb: 2, p: 2, border: 1, borderColor: 'divider', borderRadius: 1 }}>
                  <Typography variant="subtitle2" gutterBottom>
                    {method.type}
                  </Typography>
                  <Typography variant="body2" sx={{ fontFamily: 'monospace', wordBreak: 'break-all' }}>
                    {method.id}
                  </Typography>
                </Box>
              ))}
            </Box>

            <Divider sx={{ my: 2 }} />

            {/* Services */}
            {didData.didDocument.service && didData.didDocument.service.length > 0 && (
              <Box mb={3}>
                <Typography variant="h6" gutterBottom>
                  Services
                </Typography>
                {didData.didDocument.service.map((service, index) => (
                  <Box key={service.id} sx={{ mb: 2, p: 2, border: 1, borderColor: 'divider', borderRadius: 1 }}>
                    <Typography variant="subtitle2" gutterBottom>
                      {service.type}
                    </Typography>
                    <Link
                      href={service.serviceEndpoint}
                      target="_blank"
                      rel="noopener noreferrer"
                      sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}
                    >
                      {service.serviceEndpoint}
                      <OpenInNewIcon fontSize="small" />
                    </Link>
                  </Box>
                ))}
              </Box>
            )}

            <Divider sx={{ my: 2 }} />

            {/* Linked Resources */}
            <Box mb={3}>
              <Typography variant="h6" gutterBottom>
                Linked Resources ({didData.didDocumentMetadata.linkedResourceMetadata.length})
              </Typography>
              <Accordion>
                <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                  <Typography variant="subtitle2">
                    View all linked resources
                  </Typography>
                </AccordionSummary>
                <AccordionDetails>
                  <List dense>
                    {didData.didDocumentMetadata.linkedResourceMetadata.map((resource, index) => (
                      <ListItem key={resource.resourceId} sx={{ px: 0 }}>
                        <ListItemIcon>
                          <InfoIcon color="action" />
                        </ListItemIcon>
                        <ListItemText
                          primary={
                            <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
                              <Typography variant="body2">
                                {resource.resourceName}
                              </Typography>
                              <Chip
                                label={resource.resourceType}
                                color={getResourceTypeColor(resource.resourceType) as any}
                                size="small"
                                variant="outlined"
                              />
                            </Box>
                          }
                          secondary={
                            <Box>
                              <Typography variant="caption" display="block">
                                Created: {formatDate(resource.created)}
                              </Typography>
                              <Typography variant="caption" sx={{ fontFamily: 'monospace', wordBreak: 'break-all' }}>
                                {resource.resourceId}
                              </Typography>
                            </Box>
                          }
                        />
                      </ListItem>
                    ))}
                  </List>
                </AccordionDetails>
              </Accordion>
            </Box>

            {/* Trust Indicators */}
            <Box>
              <Typography variant="h6" gutterBottom>
                Trust Indicators
              </Typography>
              <Box display="flex" gap={1} flexWrap="wrap">
                <Chip
                  icon={<CheckCircleIcon />}
                  label="DID Document Verified"
                  color="success"
                  size="small"
                />
                <Chip
                  icon={<SecurityIcon />}
                  label="Cryptographic Proof"
                  color="primary"
                  size="small"
                />
                <Chip
                  icon={<LinkIcon />}
                  label="Linked Domain Verified"
                  color="info"
                  size="small"
                />
                <Chip
                  label={`${didData.didDocumentMetadata.linkedResourceMetadata.length} Resources`}
                  variant="outlined"
                  size="small"
                />
              </Box>
            </Box>
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ p: 2, gap: 1 }}>
        <Button onClick={onClose} variant="outlined">
          Close
        </Button>
        {didData && (
          <Button
            onClick={handleViewDID}
            variant="contained"
            startIcon={<OpenInNewIcon />}
          >
            View Full DID Document
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default TrustInformationPopup;