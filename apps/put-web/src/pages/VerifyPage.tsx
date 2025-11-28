import { useEffect, useState } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { Box, Typography, Container, Chip, CircularProgress, Alert, Button } from '@mui/material';
import { Lock, Upload, ArrowBack } from '@mui/icons-material';
import { VerificationResult } from '../components/VerificationResult.js';
import { useDIDComm } from '../hooks/useDIDComm.js';
import type { RiskFlag } from '@ove/schemas';

interface VerifyData {
  assetHash: string;
  c2paPresent: boolean;
  metadata?: Record<string, unknown>;
  encrypted: boolean;
  flags?: RiskFlag[];
  analyzed?: boolean; // True if this was just analyzed (not previously stored)
}

export const VerifyPage = () => {
  const { hash } = useParams<{ hash: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [data, setData] = useState<VerifyData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // DIDComm secure messaging is enabled by default
  const useDIDCommMessaging = (import.meta.env.VITE_USE_DIDCOMM ?? 'true') !== 'false';
  const { client: didcommClient, isReady: didcommReady } = useDIDComm(useDIDCommMessaging);
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

  // Check if we have analysis results from navigation state
  const analysisResult = location.state?.analysisResult;
  const wasAnalyzed = location.state?.analyzed;

  useEffect(() => {
    if (!hash) return;

    // If we have analysis results from upload, use them
    if (wasAnalyzed && analysisResult) {
      setData({
        assetHash: analysisResult.assetHash,
        c2paPresent: analysisResult.c2paPresent,
        metadata: analysisResult.metadata,
        flags: analysisResult.flags || [],
        encrypted: false,
        analyzed: true
      });
      setLoading(false);
      return;
    }

    const fetchData = async () => {
      try {
        let verifyData: VerifyData;

        // Use DIDComm if enabled and ready
        if (useDIDCommMessaging && didcommReady && didcommClient) {
          console.log('Using DIDComm secure messaging for verification');
          const result = await didcommClient.verifyHash(hash);
          verifyData = {
            assetHash: result.assetHash,
            c2paPresent: result.c2paPresent,
            metadata: result.metadata,
            encrypted: result.encrypted,
            flags: result.flags || [],
            analyzed: false
          };
        } else {
          // Fallback to traditional HTTP
          console.log('Using traditional HTTP for verification');
          const response = await fetch(`${baseUrl}/verify/${hash}`, {
            headers: {
              'ngrok-skip-browser-warning': 'true'
            }
          });
          if (!response.ok) {
            throw new Error('Asset not found');
          }
          const result = await response.json();
          verifyData = {
            assetHash: result.assetHash,
            c2paPresent: result.c2paPresent,
            metadata: result.metadata,
            encrypted: result.encrypted,
            flags: result.flags || [],
            analyzed: false
          };
        }

        setData(verifyData);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Verification failed');
      } finally {
        setLoading(false);
      }
    };

    // Wait for DIDComm to be ready if enabled
    if (useDIDCommMessaging && !didcommReady) {
      return; // Will retry when didcommReady becomes true
    }

    fetchData();
  }, [hash, useDIDCommMessaging, didcommReady, didcommClient, baseUrl, wasAnalyzed, analysisResult]);

  if (loading) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Box sx={{ textAlign: 'center' }}>
          <CircularProgress sx={{ mb: 2 }} />
          {useDIDCommMessaging && !didcommReady ? (
            <>
              <Typography variant="body1" gutterBottom>
                🔐 Initializing secure DIDComm messaging...
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Loading verification...
              </Typography>
            </>
          ) : (
            <Typography variant="body1">Loading verification...</Typography>
          )}
        </Box>
      </Container>
    );
  }

  if (error) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Alert severity="error">Error: {error}</Alert>
      </Container>
    );
  }

  if (!data) return null;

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
            Asset Verification
          </Typography>
        </Box>
        {useDIDCommMessaging && didcommReady && (
          <Chip icon={<Lock />} label="Encrypted" color="success" size="small" />
        )}
      </Box>
      {data.analyzed && (
        <Alert severity="info" sx={{ mb: 2 }}>
          This file was analyzed but is not stored in the registry. Results are based on current analysis.
        </Alert>
      )}
      <VerificationResult 
        hash={data.assetHash}
        c2paPresent={data.c2paPresent}
        metadata={data.metadata}
        flags={data.flags || []}
      />
      {data.encrypted && (
        <Alert severity="info" icon={<Lock />} sx={{ mt: 2 }}>
          Some metadata is encrypted and requires authorized access.
        </Alert>
      )}
      <Box sx={{ mt: 3, textAlign: 'center' }}>
        <Button
          variant="outlined"
          startIcon={<Upload />}
          onClick={() => navigate('/')}
          sx={{ textTransform: 'none' }}
        >
          Upload Another File
        </Button>
      </Box>
    </Container>
  );
};

