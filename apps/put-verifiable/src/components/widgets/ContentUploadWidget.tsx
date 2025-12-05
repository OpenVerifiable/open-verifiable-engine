import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Button,
  Container,
  LinearProgress,
  Alert,
  Chip,
  Paper,
} from '@mui/material';
import {
  Lock,
  VerifiedUser,
} from '@mui/icons-material';
import { Dropzone } from './Dropzone';
import { useDIDComm } from '../../hooks/useDIDComm';
import { useC2paUpload } from '../../hooks/useC2paUpload';

interface ContentUploadWidgetProps {
  accept?: string;
  apiUrl?: string;
  useDIDComm?: boolean;
  title?: string;
  description?: string;
}

interface UploadResult {
  hash?: string;
  flags?: any[];
  error?: string;
  formatSupport?: any;
  anonCredsOffer?: any;
}

export const ContentUploadWidget: React.FC<ContentUploadWidgetProps> = ({
  accept = 'image/*,video/*,audio/*,application/pdf',
  apiUrl,
  useDIDComm: propUseDIDComm,
  title = 'Upload Content',
  description = 'Upload content to generate a Proof-of-Upload credential',
}) => {
  const navigate = useNavigate();
  const [result, setResult] = useState<UploadResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  
  // DIDComm secure messaging - use prop or env var
  const useDIDCommMessaging = propUseDIDComm !== undefined 
    ? propUseDIDComm 
    : String(import.meta.env.VITE_USE_DIDCOMM ?? 'true') !== 'false';
  const { client: didcommClient, isReady: didcommReady, error: didcommError } = useDIDComm(useDIDCommMessaging);
  
  // Read C2PA manifest client-side
  const c2paData = useC2paUpload(selectedFile);
  
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileSelected = async (file: File) => {
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    setSelectedFile(file);
    setResult(null);
    setLoading(true);
    setProgress(0);

    // Wait a moment for C2PA to be read client-side
    await new Promise(resolve => setTimeout(resolve, 500));

    console.log('📤 Client C2PA:', c2paData.hasManifest ? `Hash: ${c2paData.c2paHash}` : 'No manifest');

    try {
      let response: UploadResult | undefined;
      const baseUrl = apiUrl || import.meta.env.VITE_API_URL || 'http://localhost:3000';

      // Use DIDComm if enabled and ready
      if (useDIDCommMessaging && didcommReady && didcommClient) {
        try {
          console.log('Using DIDComm secure messaging');
          setProgress(50);
          
          // Use client DID from SDK, or generate ephemeral did:key for anonymous users
          // In production, authenticated users should use their actual DID from identity system
          const entityId = didcommClient.getClientDid() || 'did:key:z6Mkanonymous';

          const didcommResponse = await didcommClient.ingestFile(file, entityId);
          setProgress(100);
          
          response = {
            hash: didcommResponse.hash,
            flags: didcommResponse.flags,
            error: didcommResponse.error,
            anonCredsOffer: didcommResponse.anonCredsOffer,
          };
        } catch (didcommError) {
          console.warn('⚠️ DIDComm upload failed, falling back to presigned URL:', didcommError);
          // Fall through to presigned URL upload
        }
      }
      
      // Use presigned URL if DIDComm not enabled, not ready, or failed
      if (!response) {
        // Use presigned URL for direct S3 upload
        console.log('Using presigned S3 upload');
        
        // Step 1: Request presigned upload URL
        setProgress(10);
        let presignResponse: Response;
        try {
          presignResponse = await fetch(`${baseUrl}/api/v1/upload/presign`, {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'ngrok-skip-browser-warning': 'true'
            },
            body: JSON.stringify({
              fileName: file.name,
              mimeType: file.type,
              contentLength: file.size,
              expiresIn: 3600
            })
          });
        } catch (fetchError) {
          // CORS or network errors will be caught here
          throw new Error(`Failed to connect to backend: ${fetchError instanceof Error ? fetchError.message : 'Network error'}. This may be a CORS issue.`);
        }

        if (!presignResponse.ok) {
          let errorData: any;
          try {
            errorData = await presignResponse.json();
          } catch {
            errorData = { error: `HTTP ${presignResponse.status}: ${presignResponse.statusText}` };
          }
          throw new Error(errorData.error || 'Failed to get upload URL');
        }

        const { uploadUrl, objectKey } = await presignResponse.json();
        console.log('📤 Got presigned URL, uploading to S3...');

        // Step 2: Upload directly to S3 using presigned URL
        setProgress(20);
        const uploadXhr = new XMLHttpRequest();
        
        uploadXhr.upload.addEventListener('progress', (e) => {
          if (e.lengthComputable) {
            const uploadPercent = (e.loaded / e.total) * 70;
            setProgress(Math.round(20 + uploadPercent));
          }
        });

        await new Promise<void>((resolve, reject) => {
          uploadXhr.addEventListener('load', () => {
            if (uploadXhr.status >= 200 && uploadXhr.status < 300) {
              console.log('✅ File uploaded to S3');
              resolve();
            } else {
              reject(new Error(`S3 upload failed: ${uploadXhr.status}`));
            }
          });
          uploadXhr.addEventListener('error', () => reject(new Error('S3 upload network error')));
          uploadXhr.addEventListener('timeout', () => reject(new Error('S3 upload timeout')));
          
          uploadXhr.open('PUT', uploadUrl);
          uploadXhr.setRequestHeader('Content-Type', file.type);
          uploadXhr.timeout = 300000; // 5 minute timeout
          uploadXhr.send(file);
        });

        // Step 3: Notify backend to process the uploaded file
        setProgress(90);
        console.log('📤 Notifying backend to process uploaded file...');
        let completeResponse: Response;
        try {
          completeResponse = await fetch(`${baseUrl}/api/v1/upload/complete`, {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'ngrok-skip-browser-warning': 'true'
            },
            body: JSON.stringify({
              objectKey,
              entityId: didcommClient?.getClientDid() || 'did:key:z6Mkanonymous',
              clientC2paHash: c2paData.c2paHash
            })
          });
        } catch (fetchError) {
          throw new Error(`Failed to connect to backend: ${fetchError instanceof Error ? fetchError.message : 'Network error'}. This may be a CORS issue.`);
        }

        if (!completeResponse.ok) {
          let errorData: any;
          try {
            errorData = await completeResponse.json();
          } catch {
            errorData = { error: `HTTP ${completeResponse.status}: ${completeResponse.statusText}` };
          }
          throw new Error(errorData.error || 'Failed to process uploaded file');
        }

        setProgress(100);
        response = await completeResponse.json();
      }

      setResult({
        ...response,
        previewUrl: objectUrl,
      } as UploadResult & { previewUrl?: string });
    } catch (error: unknown) {
      console.error('Upload failed:', error);
      
      // Detect CORS errors and provide helpful message
      let errorMessage = 'Upload failed';
      if (error instanceof Error) {
        errorMessage = error.message;
        // Check for CORS-related errors
        if (error.message.includes('CORS') || 
            error.message.includes('Failed to fetch') ||
            error.message.includes('Access-Control-Allow-Origin')) {
          errorMessage = `CORS Error: The backend server at ${baseUrl} is not allowing requests from this origin (${window.location.origin}). Please configure CORS on the backend to allow requests from ${window.location.origin}, or use a proxy.`;
        } else if (error.message.includes('Server DID not available')) {
          errorMessage = `Backend Connection Error: Unable to connect to the backend server at ${baseUrl}. Please ensure the server is running and CORS is properly configured.`;
        }
      }
      
      setResult({
        error: errorMessage,
        previewUrl: objectUrl,
      });
    } finally {
      setLoading(false);
      setProgress(0);
    }
  };

  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
            <Typography variant="h4" component="h1">
              {title}
            </Typography>
            {useDIDCommMessaging && didcommReady && (
              <Chip icon={<Lock />} label="Encrypted" color="success" size="small" />
            )}
          </Box>
          <Typography variant="body2" color="text.secondary">
            {description}
          </Typography>
        </Box>
      </Box>

      <Box sx={{ mt: 4 }}>
        {useDIDCommMessaging && !didcommReady && (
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
        {useDIDCommMessaging && didcommReady && (
          <Alert severity="success" sx={{ mb: 2 }}>
            Secure DIDComm messaging enabled
            {didcommClient && (
              <Typography variant="caption" display="block" sx={{ mt: 0.5 }}>
                Client DID: <code>{didcommClient.getClientDid()?.substring(0, 30)}...</code>
              </Typography>
            )}
          </Alert>
        )}
        {result?.error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            <Typography variant="body2" component="div">
              <strong>Upload Failed:</strong> {result.error}
            </Typography>
            {result.error.includes('CORS') && (
              <Typography variant="caption" display="block" sx={{ mt: 1 }}>
                <strong>How to fix:</strong> Configure your backend server to allow CORS requests from{' '}
                <code>{window.location.origin}</code>. Add the following headers to your backend:
                <Box component="pre" sx={{ mt: 1, p: 1, bgcolor: 'grey.100', fontSize: '0.75rem', overflow: 'auto' }}>
{`Access-Control-Allow-Origin: ${window.location.origin}
Access-Control-Allow-Methods: GET, POST, PUT, OPTIONS
Access-Control-Allow-Headers: Content-Type, Authorization`}
                </Box>
              </Typography>
            )}
          </Alert>
        )}
        <Dropzone 
          onFileSelected={handleFileSelected} 
          disabled={loading || (useDIDCommMessaging && !didcommReady)}
          accept={accept}
        />
        
        {previewUrl && (
          <Paper elevation={2} sx={{ mt: 3, p: 3 }}>
            <Typography variant="h6" gutterBottom>
              Preview
            </Typography>
            <Box sx={{ textAlign: 'center', mb: 2 }}>
              {selectedFile?.type.startsWith('image/') ? (
                <Box
                  component="img"
                  src={previewUrl}
                  alt={selectedFile?.name}
                  sx={{
                    maxWidth: '100%',
                    maxHeight: '300px',
                    borderRadius: 1,
                  }}
                />
              ) : (
                <Typography variant="body2" color="text.secondary">
                  {selectedFile?.name} ({selectedFile?.type})
                </Typography>
              )}
            </Box>
            {c2paData.hasManifest && (
              <Alert severity="success" sx={{ mb: 2 }}>
                C2PA manifest detected
              </Alert>
            )}
            {result?.hash && (
              <Box sx={{ mt: 2 }}>
                <Typography variant="subtitle2" gutterBottom>
                  Upload Hash:
                </Typography>
                <Typography
                  variant="body2"
                  component="code"
                  sx={{
                    fontFamily: 'monospace',
                    wordBreak: 'break-all',
                    display: 'block',
                    backgroundColor: 'action.hover',
                    p: 1,
                    borderRadius: 1,
                  }}
                >
                  {result.hash}
                </Typography>
                {result.hash && (
                  <Button
                    variant="contained"
                    color="primary"
                    size="medium"
                    startIcon={<VerifiedUser />}
                    onClick={() => navigate(`/verify/${result.hash}`)}
                    sx={{ mt: 2, textTransform: 'none' }}
                  >
                    View Verification Page
                  </Button>
                )}
              </Box>
            )}
            {result?.error && (
              <Alert severity="error" sx={{ mt: 2 }}>
                {result.error}
              </Alert>
            )}
          </Paper>
        )}
        
        {loading && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="body2" align="center" sx={{ mb: 1 }}>
              {progress < 100 ? `Uploading... ${progress}%` : 'Processing...'}
            </Typography>
            <LinearProgress variant="determinate" value={progress} />
          </Box>
        )}
      </Box>
    </Container>
  );
};

