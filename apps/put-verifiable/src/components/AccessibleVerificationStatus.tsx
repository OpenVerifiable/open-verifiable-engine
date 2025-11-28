import React from 'react';
import { Box, Typography, Chip, CircularProgress } from '@mui/material';
import { CheckCircle, Error, Schedule, WifiOff } from '@mui/icons-material';
import { useVerification } from './VerificationProvider';
import { useTheme } from '@mui/material/styles';
import { AccessibleText } from './AccessibleText';

/**
 * Enhanced VerificationStatus component with accessible colors
 */
export const AccessibleVerificationStatus: React.FC = () => {
  const { verificationStatus, isOnline, lastVerified } = useVerification();
  const theme = useTheme();

  const getStatusIcon = () => {
    if (!isOnline) {
      return <WifiOff sx={{ color: theme.palette.action.disabled }} />;
    }

    switch (verificationStatus) {
      case 'verified':
        return <CheckCircle sx={{ color: theme.palette.success.main }} />;
      case 'error':
        return <Error sx={{ color: theme.palette.error.main }} />;
      case 'pending':
        return <CircularProgress size={16} sx={{ color: theme.palette.info.main }} />;
      case 'offline':
        return <WifiOff sx={{ color: theme.palette.action.disabled }} />;
      default:
        return <Schedule sx={{ color: theme.palette.action.disabled }} />;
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

  const getChipStyles = () => {
    const baseStyles = {
      '& .MuiChip-label': {
        color: theme.palette.text.primary,
      },
    } as const;

    return baseStyles;
  };

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      {getStatusIcon()}
      <Chip
        label={getStatusText()}
        color={getStatusColor()}
        size="small"
        variant="outlined"
        sx={getChipStyles()}
      />
      {lastVerified && verificationStatus === 'verified' && (
        <AccessibleText 
          variant="caption" 
          sx={{ color: theme.palette.text.secondary }}
        >
          Last verified: {lastVerified.toLocaleTimeString()}
        </AccessibleText>
      )}
    </Box>
  );
};
