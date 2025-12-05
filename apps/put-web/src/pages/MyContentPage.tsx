import { useEffect, useState } from 'react';
import { useLogto } from '@logto/react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Container,
  Card,
  CardContent,
  Grid,
  CircularProgress,
  Alert,
  Button,
  Chip,
} from '@mui/material';
import { VerifiedUser, CloudUpload, Link as LinkIcon } from '@mui/icons-material';
import UserMenu from '../components/UserMenu.js';
import { useDIDComm } from '../hooks/useDIDComm.js';

interface ContentItem {
  contentHash: string;
  contentHashMnemonic?: string;
  registeredAt: string;
  storageUri: string;
  c2paPresent: boolean;
  mimeType?: string;
  dlrId?: string;
}

export const MyContentPage = () => {
  const navigate = useNavigate();
  const { isAuthenticated, signIn } = useLogto();
  const { client: didcommClient, isReady: didcommReady, error: didcommError } = useDIDComm(true);
  const [content, setContent] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthenticated && didcommReady && didcommClient) {
      loadContent();
    } else if (isAuthenticated && !didcommReady && !didcommError) {
      // Still initializing
      setLoading(true);
    } else if (isAuthenticated && didcommError) {
      setError('DIDComm not initialized. Please refresh the page.');
      setLoading(false);
    }
  }, [isAuthenticated, didcommReady, didcommClient, didcommError]);

  const loadContent = async () => {
    if (!isAuthenticated || !didcommClient || !didcommReady) {
      setError('DIDComm not ready. Please refresh the page.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await didcommClient.listMyContent(50, 0);
      setContent(data.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load content');
    } finally {
      setLoading(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Box sx={{ textAlign: 'center', py: 8 }}>
          <Typography variant="h4" gutterBottom>
            Sign in to view your content
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            You need to be signed in to view your uploaded content.
          </Typography>
          <Button
            variant="contained"
            onClick={() => signIn(`${window.location.origin}/auth/callback`)}
            sx={{ mt: 2 }}
          >
            Sign In
          </Button>
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 4 }}>
        <Typography variant="h4">My Content</Typography>
        <UserMenu onSignIn={() => signIn(`${window.location.origin}/auth/callback`)} />
      </Box>

      {loading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress />
        </Box>
      )}

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {!loading && !error && content.length === 0 && (
        <Box sx={{ textAlign: 'center', py: 8 }}>
          <CloudUpload sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
          <Typography variant="h6" gutterBottom>
            No content uploaded yet
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Upload your first file to get started
          </Typography>
          <Button
            variant="contained"
            onClick={() => navigate('/')}
          >
            Upload Content
          </Button>
        </Box>
      )}

      {!loading && !error && content.length > 0 && (
        <Grid container spacing={3}>
          {content.map((item) => (
            <Grid item xs={12} sm={6} md={4} key={item.contentHash}>
              <Card>
                <CardContent>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                    <Typography variant="subtitle2" color="text.secondary">
                      {new Date(item.registeredAt).toLocaleDateString()}
                    </Typography>
                    {item.c2paPresent && (
                      <Chip
                        icon={<VerifiedUser />}
                        label="Signed"
                        size="small"
                        color="success"
                      />
                    )}
                  </Box>
                  <Typography 
                    variant="body2" 
                    sx={{ 
                      fontFamily: 'monospace', 
                      mb: 2, 
                      wordBreak: 'break-all',
                      fontSize: '0.875rem'
                    }}
                  >
                    {item.contentHash.substring(0, 16)}...
                  </Typography>
                  {item.contentHashMnemonic && (
                    <Typography 
                      variant="caption" 
                      color="text.secondary" 
                      sx={{ 
                        display: 'block', 
                        mb: 2,
                        fontStyle: 'italic'
                      }}
                    >
                      {item.contentHashMnemonic.split(' ').slice(0, 4).join(' ')}...
                    </Typography>
                  )}
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<LinkIcon />}
                    onClick={() => navigate(`/verify/${item.contentHash}`)}
                    fullWidth
                  >
                    View Details
                  </Button>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}
    </Container>
  );
};

