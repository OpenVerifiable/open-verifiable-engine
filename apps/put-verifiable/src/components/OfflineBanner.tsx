import React from 'react';
import { Alert, Collapse, Box } from '@mui/material';
import { WifiOff as OfflineIcon } from '@mui/icons-material';
import { useVerification } from './VerificationProvider';

export const OfflineBanner: React.FC = () => {
  const { isOnline } = useVerification();

  return (
    <Collapse in={!isOnline}>
      <Box sx={{ position: 'sticky', top: 0, zIndex: 1000 }}>
        <Alert
          severity="warning"
          icon={<OfflineIcon />}
          sx={{
            borderRadius: 0,
            '& .MuiAlert-message': {
              width: '100%',
            },
          }}
        >
          You are currently offline. Content may be served from cache and may not be the latest version.
        </Alert>
      </Box>
    </Collapse>
  );
};
