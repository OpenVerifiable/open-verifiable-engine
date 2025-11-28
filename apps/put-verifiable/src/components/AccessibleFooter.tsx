import React from 'react';
import { Box, Typography, Link, Container } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { AccessibleText } from './AccessibleText';

/**
 * Enhanced Footer component with automatic contrast adjustment
 */
export const AccessibleFooter: React.FC = () => {
  const theme = useTheme();

  return (
    <Box
      component="footer"
      sx={{
        py: 3,
        px: 2,
        mt: 'auto',
        backgroundColor: theme.palette.background.paper,
        borderTop: `1px solid ${theme.palette.divider}`,
      }}
    >
      <Container maxWidth="lg">
        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column', sm: 'row' },
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 2,
          }}
        >
          <AccessibleText
            variant="body2"
            sx={{ color: theme.palette.text.secondary }}
          >
            © 2024 Open Verifiable. Built with verifiable, tamper-proof technology.
          </AccessibleText>
          
          <Box sx={{ display: 'flex', gap: 2 }}>
            <Link
              href="https://github.com/open-verifiable"
              target="_blank"
              rel="noopener noreferrer"
              variant="body2"
              sx={{
                color: theme.palette.text.primary,
                textDecoration: 'none',
                '&:hover': {
                  color: theme.palette.text.primary,
                  textDecoration: 'underline',
                  opacity: 0.8,
                },
              }}
            >
              GitHub
            </Link>
            <Link
              href="https://docs.open-verifiable.org"
              target="_blank"
              rel="noopener noreferrer"
              variant="body2"
              sx={{
                color: theme.palette.text.primary,
                textDecoration: 'none',
                '&:hover': {
                  color: theme.palette.text.primary,
                  textDecoration: 'underline',
                  opacity: 0.8,
                },
              }}
            >
              Documentation
            </Link>
            <Link
              href="/privacy"
              variant="body2"
              sx={{
                color: theme.palette.text.primary,
                textDecoration: 'none',
                '&:hover': {
                  color: theme.palette.text.primary,
                  textDecoration: 'underline',
                  opacity: 0.8,
                },
              }}
            >
              Privacy
            </Link>
          </Box>
        </Box>
      </Container>
    </Box>
  );
};
