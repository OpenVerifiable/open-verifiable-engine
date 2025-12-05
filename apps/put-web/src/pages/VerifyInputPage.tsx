import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Container,
  TextField,
  Button,
  Paper,
  Alert,
  Tabs,
  Tab,
  CircularProgress,
  Chip,
} from '@mui/material';
import { VerifiedUser, Search, ArrowBack, CloudUpload, Lock, Info } from '@mui/icons-material';
import { Dropzone } from '../components/Dropzone.js';
import { calculateFileHash } from '../lib/hash-utils.js';
import { useDIDComm } from '../hooks/useDIDComm.js';
import { useC2paUpload } from '../hooks/useC2paUpload.js';
import { mnemonicToHash, isValidMnemonic, looksLikeMnemonic, normalizeMnemonic } from '../lib/hash-mnemonic.js';

export const VerifyInputPage = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState(0); // 0 = upload, 1 = hash
  const [hash, setHash] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [processingFile, setProcessingFile] = useState(false);

  // Always use DIDComm - no HTTP fallback
  const { client: didcommClient, isReady: didcommReady, error: didcommError } = useDIDComm(true);
  
  // C2PA manifest detection
  const c2paData = useC2paUpload(selectedFile);

  const finishFileProcessing = useCallback(async () => {
    if (!selectedFile) return;
    
    try {
      // 1. Calculate file hash (always needed for lookup)
      const calculatedHash = await calculateFileHash(selectedFile);
      
      // 2. Check if we found a manifest with a different hash
      if (c2paData.hasManifest && c2paData.c2paHash && c2paData.c2paHash !== calculatedHash) {
        console.log('Manifest hash differs from file hash:', {
          manifestHash: c2paData.c2paHash,
          fileHash: calculatedHash
        });
        // Could prompt user, but for now we'll prioritize the file hash for lookup
        // as that's how the server stores assets.
        // The verify page will show the C2PA data if the record is found.
      }

      // 3. Always use DIDComm for encrypted communication
      if (didcommClient && didcommReady) {
        console.log('🔐 Using DIDComm for encrypted verify');
        
        try {
          // Send file via DIDComm - endpoint will check if exists, analyze if not
          const verifyResult = await didcommClient.verifyFile(selectedFile);
          
          // Navigate to verify page with results
          setHash(verifyResult.assetHash);
          setProcessingFile(false);
          setLoading(false);
          navigate(`/verify/${verifyResult.assetHash}`, { 
            state: { 
              analysisResult: verifyResult, 
              analyzed: verifyResult.analyzed || false 
            } 
          });
          return;
        } catch (err) {
          console.error('DIDComm verify failed:', err);
          throw err;
        }
      } else if (!didcommReady) {
        // DIDComm is enabled but not ready yet
        if (didcommError) {
          throw new Error(`DIDComm initialization failed: ${didcommError}`);
        }
        throw new Error('DIDComm client not ready. Please wait...');
      } else {
        // Fallback to HTTP (should be deprecated)
        console.warn('⚠️ Using unencrypted HTTP (DIDComm disabled)');
        
        const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';
        
        // Try hash lookup first
        try {
          const verifyResponse = await fetch(`${baseUrl}/verify/${calculatedHash}`, {
            headers: {
              'ngrok-skip-browser-warning': 'true'
            }
          });
          
          if (verifyResponse.ok) {
            // Record exists, navigate to verify page
            setHash(calculatedHash);
            setProcessingFile(false);
            setLoading(false);
            navigate(`/verify/${calculatedHash}`);
            return;
          }
        } catch (err) {
          // Continue to analysis if verify fails
          console.log('Verify lookup failed, proceeding to analysis:', err);
        }
        
        // Record not found - verify/analyze the file
        const formData = new FormData();
        formData.append('file', selectedFile);
        
        const analyzeResponse = await fetch(`${baseUrl}/api/v1/verify`, {
          method: 'POST',
          body: formData,
          headers: {
            'ngrok-skip-browser-warning': 'true'
          }
        });
        
        if (!analyzeResponse.ok) {
          const errorData = await analyzeResponse.json().catch(() => ({ error: 'Analysis failed' }));
          throw new Error(errorData.error || 'Analysis failed');
        }
        
        const analysisResult = await analyzeResponse.json();
        
        // Navigate to verify page with hash, passing analysis result via state
        setHash(calculatedHash);
        setProcessingFile(false);
        setLoading(false);
        navigate(`/verify/${calculatedHash}`, { 
          state: { analysisResult, analyzed: true } 
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process file');
      setProcessingFile(false);
      setLoading(false);
    }
  }, [selectedFile, c2paData.hasManifest, c2paData.c2paHash, navigate, didcommClient, didcommReady, didcommError]);

  // Monitor C2PA loading state - wait for C2PA to finish before processing
  useEffect(() => {
    if (selectedFile && !c2paData.isLoading && processingFile) {
      finishFileProcessing();
    }
  }, [c2paData.isLoading, selectedFile, processingFile, finishFileProcessing]);

  const handleFileSelected = async (file: File) => {
    setSelectedFile(file);
    setError(null);
    setLoading(true);
    setProcessingFile(true);
    // Processing continues in useEffect when C2PA is ready
  };

  const handleVerify = () => {
    const trimmedInput = hash.trim();
    if (!trimmedInput) {
      setError('Please enter a hash or mnemonic phrase');
      return;
    }

    let finalHash: string;

    // Check if input looks like a mnemonic phrase
    if (looksLikeMnemonic(trimmedInput)) {
      try {
        const normalized = normalizeMnemonic(trimmedInput);
        if (!isValidMnemonic(normalized)) {
          setError('Invalid mnemonic phrase. Please check that it contains exactly 24 valid BIP39 words.');
          return;
        }
        finalHash = mnemonicToHash(normalized);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to convert mnemonic to hash');
        return;
      }
    } else {
      // Validate as hash - SHA-256 is 64 hex characters
      if (trimmedInput.length !== 64 || !/^[a-f0-9]+$/i.test(trimmedInput)) {
        setError('Invalid format. Enter either a 64-character SHA-256 hash or a 23-word mnemonic phrase.');
        return;
      }
      finalHash = trimmedInput.toLowerCase();
    }

    setError(null);
    navigate(`/verify/${finalHash}`);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleVerify();
    }
  };

  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Button
            startIcon={<ArrowBack />}
            onClick={() => navigate('/')}
            sx={{ textTransform: 'none' }}
          >
            Back to Upload
          </Button>
          <Typography variant="h4" component="h1">
            Verify Asset
          </Typography>
        </Box>
        {didcommReady && (
          <Chip icon={<Lock />} label="Encrypted" color="success" size="small" />
        )}
      </Box>

      <Paper sx={{ p: 4 }}>
        <Tabs value={tab} onChange={(_, newValue) => setTab(newValue)} sx={{ mb: 3 }}>
          <Tab 
            icon={<CloudUpload />} 
            iconPosition="start"
            label="Upload File" 
            sx={{ textTransform: 'none' }}
          />
          <Tab 
            icon={<Search />} 
            iconPosition="start"
            label="Enter Hash" 
            sx={{ textTransform: 'none' }}
          />
        </Tabs>

        {!didcommReady && (
          <Alert
            severity={didcommError ? 'error' : 'warning'}
            sx={{ mb: 2 }}
          >
            {didcommError ? (
              <>
                Failed to initialize DIDComm: {didcommError}
                <Typography variant="caption" display="block" sx={{ mt: 0.5 }}>
                  Falling back to HTTP (unencrypted)
                </Typography>
              </>
            ) : (
              '🔐 Initializing secure DIDComm messaging...'
            )}
          </Alert>
        )}

        {didcommReady && (
          <Alert severity="success" sx={{ mb: 2 }}>
            Secure DIDComm messaging enabled
            {didcommClient && (
              <Typography variant="caption" display="block" sx={{ mt: 0.5 }}>
                Client DID: <code>{didcommClient.getClientDid()?.substring(0, 30)}...</code>
              </Typography>
            )}
          </Alert>
        )}

        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        {tab === 0 && (
          <Box>
            <Typography variant="body1" color="text.secondary" sx={{ mb: 2 }}>
              Upload the asset file you want to verify. We'll calculate its hash, check for a C2PA manifest, and verify it against the registry.
            </Typography>

            <Alert severity="info" sx={{ mb: 2 }} icon={<Info />}>
              <Typography variant="caption" component="div">
                <strong>Supported formats:</strong> Images (JPEG, PNG, TIFF, AVIF, HEIF, WebP), Videos (MP4, MOV, AVI), Audio (MP3, WAV, FLAC)
              </Typography>
            </Alert>

            {loading ? (
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <CircularProgress sx={{ mb: 2 }} />
                <Typography variant="body2" color="text.secondary">
                  {c2paData.isLoading ? 'Checking for C2PA manifest...' : 'Calculating hash...'}
                </Typography>
                {selectedFile && (
                  <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                    {selectedFile.name}
                  </Typography>
                )}
              </Box>
            ) : (
              <Dropzone 
                onFileSelected={handleFileSelected} 
                disabled={loading || !didcommReady}
                showFileTypeInfo={false}
              />
            )}
          </Box>
        )}

        {tab === 1 && (
          <Box>
            <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
              Enter the SHA-256 hash or mnemonic phrase of an asset to view its verification details and provenance information.
            </Typography>

            <TextField
              fullWidth
              label="Hash or Mnemonic Phrase"
              placeholder="Enter 64-character hash or 24-word mnemonic phrase"
              value={hash}
              onChange={(e) => {
                setHash(e.target.value);
                setError(null);
              }}
              onKeyPress={handleKeyPress}
              sx={{ mb: 3 }}
              helperText={
                looksLikeMnemonic(hash.trim())
                  ? "Mnemonic phrase detected - will be converted to hash"
                  : "Paste the SHA-256 hash (64 hex chars) or mnemonic phrase (24 words) of the asset you want to verify"
              }
              multiline
              rows={looksLikeMnemonic(hash.trim()) ? 3 : 1}
            />

            <Button
              fullWidth
              variant="contained"
              size="large"
              startIcon={<Search />}
              onClick={handleVerify}
              disabled={!hash.trim()}
              sx={{ textTransform: 'none' }}
            >
              Verify Asset
            </Button>
          </Box>
        )}
      </Paper>

      <Box sx={{ mt: 4, p: 2, bgcolor: 'background.default', borderRadius: 1 }}>
        <Typography variant="body2" color="text.secondary">
          <strong>Tip:</strong> Uploading a file is the easiest way to verify. If you already have the hash, you can enter it manually using the "Enter Hash" tab.
        </Typography>
      </Box>
    </Container>
  );
};

