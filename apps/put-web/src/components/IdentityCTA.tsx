import { Box, Typography, Button, Paper, Stack } from '@mui/material';
import { Edit } from '@mui/icons-material';

interface IdentityCTAProps {
  onConnect: () => void;
  onSign?: () => void;
  signing?: boolean;
  disabled?: boolean;
  uploadHash?: string;
}

export const IdentityCTA = ({ 
  onConnect, 
  onSign, 
  signing = false, 
  disabled = false,
  uploadHash 
}: IdentityCTAProps) => {
  return (
    <Paper
      sx={{
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        color: 'white',
        p: 3,
        borderRadius: 2,
        mt: 4,
        textAlign: 'center',
      }}
    >
      <Typography variant="h5" sx={{ mb: 1, fontWeight: 600 }}>
        Sign Your Content
      </Typography>
      <Typography variant="body1" sx={{ mb: 2, opacity: 0.9 }}>
        You can sign your content now, or connect your identity to unlock anchoring and earn trust points
      </Typography>
      <Stack 
        direction="row" 
        spacing={2} 
        justifyContent="center" 
        flexWrap="wrap"
        sx={{ mb: 2 }}
      >
        {onSign && (
          <Button
            onClick={onSign}
            disabled={signing || disabled || !uploadHash}
            variant="contained"
            startIcon={<Edit />}
            sx={{
              backgroundColor: 'white',
              color: 'primary.main',
              '&:hover': {
                backgroundColor: 'grey.100',
              },
              '&:disabled': {
                backgroundColor: 'rgba(255, 255, 255, 0.3)',
                color: 'rgba(255, 255, 255, 0.5)',
              },
            }}
          >
            {signing ? 'Signing...' : 'Sign Only'}
          </Button>
        )}
        <Button
          onClick={onConnect}
          variant="outlined"
          sx={{
            borderColor: 'white',
            color: 'white',
            '&:hover': {
              borderColor: 'white',
              backgroundColor: 'rgba(255, 255, 255, 0.1)',
            },
          }}
        >
          Connect Identity with Logto
        </Button>
      </Stack>
      <Typography variant="body2" sx={{ mt: 1, opacity: 0.8 }}>
        Signing available now • Anchoring requires identity connection
      </Typography>
      <Typography variant="body2" sx={{ mt: 1, opacity: 0.7, fontSize: '0.75rem' }}>
        Earn +15 trust points with device binding | +1 for verified presence
      </Typography>
    </Paper>
  );
};



