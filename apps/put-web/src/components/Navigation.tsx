import { Link, useLocation } from 'react-router-dom';
import { useLogto } from '@logto/react';
import { AppBar, Toolbar, Typography, Button, Box, Chip } from '@mui/material';
import { Upload, VerifiedUser, Lock, Folder, Feedback } from '@mui/icons-material';

export const Navigation = () => {
  const location = useLocation();
  const { isAuthenticated } = useLogto();
  const isUploadPage = location.pathname === '/';
  const isVerifyPage = location.pathname.startsWith('/verify');
  const isMyContentPage = location.pathname === '/my-content';
  const isFeedbackAdminPage = location.pathname === '/admin/feedback';

  return (
    <AppBar position="static" sx={{ mb: 4 }}>
      <Toolbar>
        <Typography variant="h6" component="div" sx={{ flexGrow: 1, fontWeight: 600 }}>
          Open Verifiable PUT
        </Typography>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Button
            component={Link}
            to="/"
            startIcon={<Upload />}
            color={isUploadPage ? 'secondary' : 'inherit'}
            variant={isUploadPage ? 'contained' : 'text'}
            sx={{ 
              textTransform: 'none',
              fontWeight: isUploadPage ? 600 : 400
            }}
          >
            Upload
          </Button>
          <Button
            component={Link}
            to="/verify"
            startIcon={<VerifiedUser />}
            color={isVerifyPage ? 'secondary' : 'inherit'}
            variant={isVerifyPage ? 'contained' : 'text'}
            sx={{ 
              textTransform: 'none',
              fontWeight: isVerifyPage ? 600 : 400
            }}
          >
            Verify
          </Button>
          {isAuthenticated && (
            <>
              <Button
                component={Link}
                to="/my-content"
                startIcon={<Folder />}
                color={isMyContentPage ? 'secondary' : 'inherit'}
                variant={isMyContentPage ? 'contained' : 'text'}
                sx={{ 
                  textTransform: 'none',
                  fontWeight: isMyContentPage ? 600 : 400
                }}
              >
                My Content
              </Button>
              <Button
                component={Link}
                to="/admin/feedback"
                startIcon={<Feedback />}
                color={isFeedbackAdminPage ? 'secondary' : 'inherit'}
                variant={isFeedbackAdminPage ? 'contained' : 'text'}
                sx={{ 
                  textTransform: 'none',
                  fontWeight: isFeedbackAdminPage ? 600 : 400
                }}
              >
                Feedback
              </Button>
            </>
          )}
        </Box>
      </Toolbar>
    </AppBar>
  );
};

