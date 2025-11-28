import React from 'react';
import { Box, Typography, Chip, CircularProgress } from '@mui/material';
import { CheckCircle, Error, Schedule, WifiOff } from '@mui/icons-material';
import { useVerification } from './VerificationProvider';

export const VerificationStatus: React.FC = () => {
  const { verificationStatus, isOnline, lastVerified } = useVerification();

  const getStatusIcon = () => {
    if (!isOnline) {
      return <WifiOff color="disabled" />;
    }

    switch (verificationStatus) {
      case 'verified':
        return <CheckCircle color="success" />;
      case 'error':
        return <Error color="error" />;
      case 'pending':
        return <CircularProgress size={16} />;
      case 'offline':
        return <WifiOff color="disabled" />;
      default:
        return <Schedule color="disabled" />;
    }
  };

  const getStatusText = () => {
    if (!isOnline) {
      return 'Offline';
    }

    switch (verificationStatus) {
      case 'verified':
        return 'Verified';
      case 'error':
        return 'Verification Failed';
      case 'pending':
        return 'Verifying...';
      case 'offline':
        return 'Offline';
      default:
        return 'Unknown';
    }
  };

  const getStatusColor = (): 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning' => {
    if (!isOnline) {
      return 'default';
    }

    switch (verificationStatus) {
      case 'verified':
        return 'success';
      case 'error':
        return 'error';
      case 'pending':
        return 'info';
      case 'offline':
        return 'default';
      default:
        return 'default';
    }
  };

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      {getStatusIcon()}
      <Chip
        label={getStatusText()}
        color={getStatusColor()}
        size="small"
        variant="outlined"
      />
      {lastVerified && verificationStatus === 'verified' && (
        <Typography variant="caption" color="text.secondary">
          Last verified: {lastVerified.toLocaleTimeString()}
        </Typography>
      )}
    </Box>
  );
};
