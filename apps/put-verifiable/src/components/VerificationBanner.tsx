import React from 'react';
import { Alert, Collapse, Box } from '@mui/material';
import { 
  CheckCircle as VerifiedIcon, 
  Error as ErrorIcon,
  Security as PendingIcon 
} from '@mui/icons-material';
import { useVerification } from './VerificationProvider';

export const VerificationBanner: React.FC = () => {
  const { verificationStatus, isOnline } = useVerification();

  if (!isOnline || verificationStatus === 'verified') {
    return null;
  }

  const getAlertProps = () => {
    switch (verificationStatus) {
      case 'error':
        return {
          severity: 'error' as const,
          icon: <ErrorIcon />,
          message: 'Content verification failed. This content may have been tampered with.',
        };
      case 'pending':
        return {
          severity: 'info' as const,
          icon: <PendingIcon />,
          message: 'Verifying content integrity...',
        };
      default:
        return null;
    }
  };

  const alertProps = getAlertProps();
  if (!alertProps) return null;

  return (
    <Collapse in={verificationStatus !== 'verified'}>
      <Box sx={{ position: 'sticky', top: 0, zIndex: 999 }}>
        <Alert
          severity={alertProps.severity}
          icon={alertProps.icon}
          sx={{
            borderRadius: 0,
            '& .MuiAlert-message': {
              width: '100%',
            },
          }}
        >
          {alertProps.message}
        </Alert>
      </Box>
    </Collapse>
  );
};
