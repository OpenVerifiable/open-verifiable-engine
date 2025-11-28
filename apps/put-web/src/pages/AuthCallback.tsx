import { useHandleSignInCallback } from '@logto/react';
import { useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { Box, Typography, CircularProgress, Alert } from '@mui/material';

export const AuthCallback = () => {
  const navigate = useNavigate();
  const { isLoading, error } = useHandleSignInCallback(() => {
    // Redirect to home after successful sign in
    navigate('/');
  });

  useEffect(() => {
    if (error) {
      console.error('Sign in callback error:', error);
      // Redirect back to home on error
      setTimeout(() => navigate('/'), 3000);
    }
  }, [error, navigate]);

  if (isLoading) {
    return (
      <Box sx={{ p: 4, textAlign: 'center' }}>
        <CircularProgress sx={{ mb: 2 }} />
        <Typography variant="h5" gutterBottom>
          Completing sign in...
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Please wait...
        </Typography>
      </Box>
    );
  }

  if (error) {
    return (
      <Box sx={{ p: 4, textAlign: 'center' }}>
        <Alert severity="error" sx={{ mb: 2 }}>
          <Typography variant="h6" gutterBottom>
            Sign in error
          </Typography>
          <Typography variant="body2">{error.message}</Typography>
        </Alert>
        <Typography variant="body2" color="text.secondary">
          Redirecting...
        </Typography>
      </Box>
    );
  }

  return null;
};


