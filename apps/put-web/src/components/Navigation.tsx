import { Link, useLocation } from 'react-router-dom';
import { AppBar, Toolbar, Typography, Button, Box, Chip } from '@mui/material';
import { Upload, VerifiedUser, Lock } from '@mui/icons-material';

export const Navigation = () => {
  const location = useLocation();
  const isUploadPage = location.pathname === '/';
  const isVerifyPage = location.pathname.startsWith('/verify');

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
        </Box>
      </Toolbar>
    </AppBar>
  );
};

