import React, { useState, useEffect } from 'react';
import { useC2pa } from '@contentauth/react';
import { selectProducer, generateVerifyUrl } from '../utils/c2pa-helpers';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Chip,
  Alert,
  CircularProgress,
  TextField,
  Tabs,
  Tab,
  InputAdornment,
} from '@mui/material';
import {
  VerifiedUser,
  Upload,
  CheckCircle,
  Cancel,
  Warning,
  Camera,
  SmartToy,
  Edit,
  Info,
  OpenInNew,
  Link,
  Search,
} from '@mui/icons-material';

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

interface VerificationResult {
  isValid: boolean;
  hasC2PA: boolean;
  hasCAWG: boolean;
  creator?: string;
  timestamp?: string;
  modifications?: string[];
  warnings?: string[];
  manifest?: ManifestLike;
  producer?: unknown;
  viewMoreUrl?: string;
  provenance?: ProvenanceLike;
}

interface C2PAVerifierProps {
  accept?: string;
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

const C2PAVerifier: React.FC<C2PAVerifierProps> = ({ accept }) => {
  const [isVerifying, setIsVerifying] = useState(false);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState(0);
  const [uriInput, setUriInput] = useState('');
  const [uriError, setUriError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || isProcessing) return;

    console.log('📁 File uploaded:', { name: file.name, size: file.size, type: file.type });
    
    setIsVerifying(true);
    setIsProcessing(true);
    setResult(null);
    setUriError(null);
    
    // Create object URL for the file
    const objectUrl = URL.createObjectURL(file);
    console.log('🔗 Created object URL:', objectUrl);
    setImageSrc(objectUrl);
  };

  const handleUriVerification = async () => {
    if (!uriInput.trim() || isProcessing) {
      if (!uriInput.trim()) {
        setUriError('Please enter a valid URL');
      }
      return;
    }

    try {
      // Validate URL
      const url = new URL(uriInput.trim());
      console.log('🌐 URI verification started for:', url.href);
      
      setIsVerifying(true);
      setIsProcessing(true);
      setResult(null);
      setUriError(null);
      
      // Use the URI directly
      setImageSrc(uriInput.trim());
    } catch (error) {
      console.log('❌ Invalid URL:', uriInput.trim(), error);
      setUriError('Please enter a valid URL (e.g., https://example.com/image.jpg)');
    }
  };

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setActiveTab(newValue);
    setResult(null);
    setImageSrc(null);
    setUriError(null);
    setIsVerifying(false);
    setIsProcessing(false);
  };

  // C2PA verification using the real c2pa package
  const [provenance, setProvenance] = useState<ProvenanceLike | null>(null);
  const [manifest, setManifest] = useState<ManifestLike | undefined>(undefined);
  const [producer, setProducer] = useState<unknown>(null);
  const viewMoreUrl = imageSrc ? generateVerifyUrl(imageSrc) : '';

  // Debug logging
  console.log('🔍 C2PAVerifier Debug:', {
    imageSrc,
    hasProvenance: !!provenance,
    provenance,
    hasManifest: !!manifest,
    manifest,
    hasProducer: !!producer,
    producer,
    viewMoreUrl
  });

  // Read C2PA data when imageSrc changes
  useEffect(() => {
    if (!imageSrc) {
      setProvenance(null);
      setManifest(undefined);
      setProducer(null);
      setIsProcessing(false);
      return;
    }

    const readC2paData = async () => {
      try {
        console.log('🚀 Starting C2PA read for:', imageSrc);
        
        // Use @contentauth/c2pa-web instead of deprecated c2pa package
        const { createC2pa } = await import('@contentauth/c2pa-web');
        
        console.log('📦 Loading C2PA library from @contentauth/c2pa-web');
        
        // Initialize the c2pa SDK
        const c2pa = await createC2pa({
          wasmSrc: `https://cdn.jsdelivr.net/npm/@contentauth/c2pa-web@0.5.1/dist/resources/c2pa_bg.wasm`,
        });

        console.log('📦 C2PA instance created');

        // Read the image
        const result = await c2pa.read(imageSrc);
        
        console.log('📖 C2PA read result:', result);

        // Extract manifest and producer
        const manifestStore = result.manifestStore;
        const activeManifest = manifestStore?.activeManifest;
        const producerData = activeManifest ? selectProducer(activeManifest) : null;

        console.log('📋 Extracted data:', {
          hasManifestStore: !!manifestStore,
          hasActiveManifest: !!activeManifest,
          manifestStore,
          activeManifest,
          producerData
        });

        // Update state
        setProvenance({
          manifestStore,
          validationStatus: result.validationStatus,
          error: result.error
        } as ProvenanceLike);
        
        setManifest(activeManifest as ManifestLike);
        setProducer(producerData);

        // Clean up
        c2pa.dispose();
        
      } catch (error) {
        console.error('❌ C2PA read error:', error);
        setProvenance({
          error: { name: 'ReadError', message: error instanceof Error ? error.message : 'Unknown error' }
        } as ProvenanceLike);
        setManifest(undefined);
        setProducer(null);
        setIsProcessing(false);
      }
    };

    readC2paData();
  }, [imageSrc]);

  // Process verification results when C2PA data changes
  useEffect(() => {
    if (!imageSrc) return;

    const processVerification = () => {
      console.log('🔄 Processing verification for:', imageSrc);
      console.log('📊 Current state:', { provenance, manifest, producer });
      
      const isInvalid = Boolean(provenance?.error || provenance?.validationStatus === 'invalid');
      const isUnavailable = provenance?.error?.name === 'NetworkError' || provenance?.error?.message?.toLowerCase?.().includes('network');
      const hasNoManifest = !manifest && !isInvalid && !isUnavailable;
      
      console.log('🔍 Verification analysis:', {
        isInvalid,
        isUnavailable,
        hasNoManifest,
        hasManifest: !!manifest,
        error: provenance?.error,
        validationStatus: provenance?.validationStatus
      });
      
      // Check for CAWG assertions (creator assertions)
      const hasCAWG = Boolean(
        manifest?.assertions?.data?.find(assertion => 
          assertion.kind === 'cawg' || 
          assertion.label?.toLowerCase().includes('cawg') ||
          assertion.data?.author?.some(author => author['@id']?.includes('did:'))
        )
      );

      console.log('🎯 CAWG analysis:', {
        hasCAWG,
        assertions: manifest?.assertions?.data,
        assertionCount: manifest?.assertions?.data?.length || 0
      });

      const verificationResult: VerificationResult = {
        isValid: !isInvalid && !hasNoManifest,
        hasC2PA: Boolean(manifest),
        hasCAWG,
        creator: manifest?.assertions?.data?.find(assertion => 
          assertion.data?.author?.[0]?.['@id']
        )?.data?.author?.[0]?.['@id'],
        timestamp: manifest?.signatureInfo?.time,
        modifications: manifest?.ingredients?.map(ingredient => 
          ingredient.manifest?.title || ingredient.title || 'Unknown modification'
        ) || [],
        warnings: isUnavailable ? ['Network error during verification'] : [],
        manifest,
        producer,
        viewMoreUrl,
        provenance,
      };

      console.log('✅ Final verification result:', verificationResult);
      setResult(verificationResult);
      setIsVerifying(false);
      setIsProcessing(false);
    };

    // If we have a manifest, process immediately
    if (manifest) {
      console.log('⚡ Manifest found, processing immediately');
      processVerification();
      return;
    }

    // If we have an error, process immediately
    if (provenance?.error) {
      console.log('❌ Error found, processing immediately:', provenance.error);
      processVerification();
      return;
    }

    // Otherwise, wait a bit for C2PA processing to complete
    console.log('⏳ No manifest or error yet, waiting 3 seconds for C2PA processing...');
    const timeout = setTimeout(() => {
      console.log('⏰ Timeout reached, processing verification');
      processVerification();
    }, 3000); // 3 second delay to allow C2PA processing

    return () => {
      console.log('🧹 Cleaning up timeout');
      clearTimeout(timeout);
    };
  }, [imageSrc, manifest, provenance, producer, viewMoreUrl]);

  // Cleanup object URL when component unmounts or new file is uploaded
  useEffect(() => {
    return () => {
      if (imageSrc && imageSrc.startsWith('blob:')) {
        URL.revokeObjectURL(imageSrc);
      }
    };
  }, [imageSrc]);

  // Cleanup blob URLs when switching tabs or resetting
  useEffect(() => {
    return () => {
      if (imageSrc && imageSrc.startsWith('blob:')) {
        URL.revokeObjectURL(imageSrc);
      }
    };
  }, [activeTab]);

  const getStatusIcon = () => {
    if (!result) return null;
    
    if (result.isValid) {
      return <CheckCircle sx={{ color: 'success.main', fontSize: 40 }} />;
    } else {
      return <Cancel sx={{ color: 'error.main', fontSize: 40 }} />;
    }
  };

  const getStatusColor = () => {
    if (!result) return 'default';
    return result.isValid ? 'success' : 'error';
  };

  return (
    <Card sx={{ maxWidth: 600, mx: 'auto', p: 3 }}>
      <CardContent>
        <Typography variant="h5" component="h2" gutterBottom sx={{ fontWeight: 700, mb: 3 }}>
          Content Authenticity Verifier
        </Typography>
        
        <Typography variant="body1" color="text.secondary" sx={{ mb: 2 }}>
          Upload an image to verify its C2PA content credentials and CAWG creator assertions.
        </Typography>
        
        <Alert severity="info" sx={{ mb: 4 }}>
          <Typography variant="body2">
            <strong>Note:</strong> Most regular images don't contain C2PA credentials. 
            To test this verifier, you'll need images that have been processed with C2PA-enabled tools 
            like Adobe Photoshop, Lightroom, or other C2PA-compatible applications.
          </Typography>
        </Alert>

        {/* Tabs for Upload vs URI */}
        <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
          <Tabs value={activeTab} onChange={handleTabChange} aria-label="verification method">
            <Tab 
              icon={<Upload />} 
              label="Upload File" 
              iconPosition="start"
              disabled={isVerifying}
            />
            <Tab 
              icon={<Link />} 
              label="Verify URL" 
              iconPosition="start"
              disabled={isVerifying}
            />
          </Tabs>
        </Box>

        {/* Upload Tab Content */}
        {activeTab === 0 && (
          <Box sx={{ textAlign: 'center', mb: 4 }}>
            <input
              accept={accept || "image/*"}
              style={{ display: 'none' }}
              id="c2pa-file-upload"
              type="file"
              onChange={handleFileUpload}
              disabled={isVerifying || isProcessing}
            />
            <label htmlFor="c2pa-file-upload">
              <Button
                variant="contained"
                component="span"
                startIcon={isVerifying || isProcessing ? <CircularProgress size={20} /> : <Upload />}
                disabled={isVerifying || isProcessing}
                sx={{ mb: 2 }}
              >
                {isVerifying || isProcessing ? 'Verifying...' : 'Upload Image'}
              </Button>
            </label>
          </Box>
        )}

        {/* URI Tab Content */}
        {activeTab === 1 && (
          <Box sx={{ mb: 4 }}>
            <TextField
              fullWidth
              label="Image URL"
              placeholder="https://example.com/image.jpg"
              value={uriInput}
              onChange={(e) => setUriInput(e.target.value)}
              disabled={isVerifying || isProcessing}
              error={!!uriError}
              helperText={uriError || "Enter the URL of an image to verify"}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Link />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <Button
                      variant="contained"
                      onClick={handleUriVerification}
                      disabled={isVerifying || isProcessing || !uriInput.trim()}
                      startIcon={isVerifying || isProcessing ? <CircularProgress size={20} /> : <Search />}
                      sx={{ ml: 1 }}
                    >
                      {isVerifying || isProcessing ? 'Verifying...' : 'Verify'}
                    </Button>
                  </InputAdornment>
                ),
              }}
              onKeyPress={(e) => {
                if (e.key === 'Enter' && !isVerifying && !isProcessing && uriInput.trim()) {
                  handleUriVerification();
                }
              }}
            />
            
            {/* Example URLs */}
            <Box sx={{ mt: 2 }}>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                <strong>Example C2PA-enabled images:</strong>
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Button
                  variant="text"
                  size="small"
                  onClick={() => {
                    setUriInput('https://gray-objective-tiglon-784.mypinata.cloud/ipfs/QmUi1EHV5hUSVJ2fXu7Ehskn3EmemTd5p2UvSZGLhF6vB3');
                  }}
                  disabled={isVerifying || isProcessing}
                  sx={{ textTransform: 'none', justifyContent: 'flex-start', textAlign: 'left' }}
                >
                  IPFS C2PA Image (AI-generated with Adobe Firefly)
                </Button>
                <Button
                  variant="text"
                  size="small"
                  onClick={() => {
                    setUriInput('https://raw.githubusercontent.com/contentauth/c2pa-js/main/tools/testing/fixtures/images/CAICAI.jpg');
                  }}
                  disabled={isVerifying || isProcessing}
                  sx={{ textTransform: 'none', justifyContent: 'flex-start', textAlign: 'left' }}
                >
                  C2PA Test Image (CAICAI.jpg)
                </Button>
                <Button
                  variant="text"
                  size="small"
                  onClick={() => {
                    setUriInput('https://contentcredentials.org/verify');
                  }}
                  disabled={isVerifying || isProcessing}
                  sx={{ textTransform: 'none', justifyContent: 'flex-start' }}
                >
                  Visit Content Credentials Verify Tool for more samples
                </Button>
              </Box>
            </Box>
          </Box>
        )}

        {result && (
          <Box>
            {/* Image Preview */}
            {imageSrc && (
              <Box sx={{ mb: 3, textAlign: 'center' }}>
                <Box sx={{ 
                  maxWidth: 300, 
                  maxHeight: 200, 
                  mx: 'auto',
                  borderRadius: 2,
                  overflow: 'hidden',
                  border: 1,
                  borderColor: 'divider',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  bgcolor: 'grey.50'
                }}>
                  <img 
                    src={imageSrc} 
                    alt="Verified content"
                    style={{ 
                      maxWidth: '100%', 
                      maxHeight: '100%', 
                      objectFit: 'contain',
                    }}
                  />
                </Box>
                <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                  {imageSrc.startsWith('blob:') ? 'Uploaded file' : 'Remote image'}
                </Typography>
              </Box>
            )}

            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
              {getStatusIcon()}
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 600 }}>
                  Verification Complete
                </Typography>
                <Chip
                  label={result.isValid ? 'Authentic' : 'Modified'}
                  color={getStatusColor()}
                  variant="filled"
                  size="small"
                />
              </Box>
            </Box>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 3 }}>
              <Chip
                icon={<VerifiedUser />}
                label="C2PA"
                color={result.hasC2PA ? 'success' : 'default'}
                variant={result.hasC2PA ? 'filled' : 'outlined'}
              />
              <Chip
                icon={<VerifiedUser />}
                label="CAWG"
                color={result.hasCAWG ? 'success' : 'default'}
                variant={result.hasCAWG ? 'filled' : 'outlined'}
              />
            </Box>

            {/* Disclosure Label */}
            {getDisclosureLabel(result.manifest) && (
              <Box sx={{ mb: 2 }}>
                <Chip
                  icon={getDisclosureLabel(result.manifest)?.icon}
                  label={getDisclosureLabel(result.manifest)?.label}
                  color={getDisclosureLabel(result.manifest)?.color}
                  variant="outlined"
                  size="medium"
                />
              </Box>
            )}

            {/* Creator Information */}
            {result.creator && (
              <Alert severity="info" sx={{ mb: 2 }}>
                <Typography variant="body2">
                  <strong>Creator:</strong> {result.creator}
                </Typography>
              </Alert>
            )}

            {/* Signature Information */}
            {result.manifest?.signatureInfo && (
              <Alert severity="info" sx={{ mb: 2 }}>
                <Typography variant="body2">
                  <strong>Issued by:</strong> {result.manifest.signatureInfo.issuer}
                </Typography>
                <Typography variant="body2">
                  <strong>Signed:</strong> {new Date(result.manifest.signatureInfo.time).toLocaleDateString()}
                </Typography>
              </Alert>
            )}

            {/* Claim Generator */}
            {result.manifest?.claimGenerator && (
              <Alert severity="info" sx={{ mb: 2 }}>
                <Typography variant="body2">
                  <strong>Created with:</strong> {result.manifest.claimGenerator.split(' ')[0]?.replace(/_/g, ' ').replace(/\//g, ' ')}
                </Typography>
              </Alert>
            )}

            {/* Source Files/Ingredients */}
            {result.manifest?.ingredients && result.manifest.ingredients.length > 0 && (
              <Alert severity="info" sx={{ mb: 2 }}>
                <Typography variant="body2">
                  <strong>Source files ({result.manifest.ingredients.length}):</strong>
                </Typography>
                {result.manifest.ingredients.slice(0, 3).map((ingredient, index) => (
                  <Typography key={index} variant="body2" sx={{ ml: 2 }}>
                    • {ingredient.format || 'Unknown'} - {ingredient.title || ingredient.manifest?.title || 'Unknown file'}
                  </Typography>
                ))}
                {result.manifest.ingredients.length > 3 && (
                  <Typography variant="body2" sx={{ ml: 2 }}>
                    • +{result.manifest.ingredients.length - 3} more files
                  </Typography>
                )}
              </Alert>
            )}

            {/* Warnings */}
            {result.warnings && result.warnings.length > 0 && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                <Typography variant="body2">
                  <strong>Warnings:</strong> {result.warnings.join(', ')}
                </Typography>
              </Alert>
            )}

            {/* Error Messages */}
            {!result.isValid && (
              <Alert severity={result.hasC2PA ? "error" : "warning"}>
                <Typography variant="body2">
                  {result.provenance?.error 
                    ? `Verification failed: ${result.provenance.error.message || result.provenance.error.name}`
                    : result.hasC2PA 
                      ? "This content has been modified or lacks proper authenticity credentials."
                      : "No C2PA credentials found in this image. This doesn't mean the image is fake - it just means it wasn't created or processed with C2PA-enabled tools."
                  }
                </Typography>
              </Alert>
            )}

            {/* Debug Information */}
            {process.env.NODE_ENV === 'development' && (
              <Alert severity="info" sx={{ mb: 2 }}>
                <Typography variant="body2">
                  <strong>Debug Info:</strong>
                </Typography>
                <Typography variant="body2" sx={{ fontSize: '0.75rem', mt: 1 }}>
                  Has Manifest: {result.manifest ? 'Yes' : 'No'}<br/>
                  Manifest Title: {result.manifest?.title || 'None'}<br/>
                  Has Error: {result.provenance?.error ? 'Yes' : 'No'}<br/>
                  Error: {result.provenance?.error?.message || result.provenance?.error?.name || 'None'}<br/>
                  Validation Status: {result.provenance?.validationStatus || 'Unknown'}<br/>
                  Image Source: {imageSrc ? 'Set' : 'Not set'}<br/>
                  Raw Provenance: {provenance ? JSON.stringify(provenance, null, 2).substring(0, 200) + '...' : 'None'}
                </Typography>
              </Alert>
            )}

            {/* View More Button */}
            {result.viewMoreUrl && (
              <Box sx={{ mt: 2, textAlign: 'center' }}>
                <Button
                  variant="outlined"
                  href={result.viewMoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  startIcon={<VerifiedUser />}
                >
                  Inspect in Verify
                </Button>
              </Box>
            )}

            {/* Help Section for No Credentials */}
            {!result.hasC2PA && !result.isValid && (
              <Alert severity="info" sx={{ mt: 2 }}>
                <Typography variant="body2" gutterBottom>
                  <strong>Want to test with C2PA-enabled images?</strong>
                </Typography>
                <Typography variant="body2" sx={{ mb: 2 }}>
                  You can find sample C2PA images at:
                </Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <Button
                    variant="text"
                    size="small"
                    href="https://contentcredentials.org/verify"
                    target="_blank"
                    rel="noopener noreferrer"
                    startIcon={<OpenInNew />}
                  >
                    Content Credentials Verify Tool
                  </Button>
                  <Button
                    variant="text"
                    size="small"
                    href="https://c2pa.org/samples"
                    target="_blank"
                    rel="noopener noreferrer"
                    startIcon={<OpenInNew />}
                  >
                    C2PA Sample Images
                  </Button>
                </Box>
              </Alert>
            )}
          </Box>
        )}
      </CardContent>
    </Card>
  );
};

export default C2PAVerifier;
