import React from 'react';
import { Box, Paper, Typography, Grid, Divider } from '@mui/material';
import { VerifiableLogo } from './VerifiableLogo';

/**
 * Demo component showing the VerifiableLogo in different configurations
 * This demonstrates how the logo is loaded from the DLR and verified
 */
export const LogoDemo: React.FC = () => {
  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom>
        Verifiable Logo Demo
      </Typography>
      
      <Typography variant="body1" paragraph>
        This demo shows the OpenVerifiable logo loaded from a Decentralized Linked Resource (DLR).
        The logo is verified and comes from the trusted registry, ensuring authenticity.
      </Typography>

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              Default Logo (40px height)
            </Typography>
            <VerifiableLogo />
          </Paper>
        </Grid>

        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              Large Logo (80px height)
            </Typography>
            <VerifiableLogo height={80} />
          </Paper>
        </Grid>

        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              Logo without Link
            </Typography>
            <VerifiableLogo linkToHome={false} />
          </Paper>
        </Grid>

        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              Custom Size (60x200px)
            </Typography>
            <VerifiableLogo height={60} width={200} />
          </Paper>
        </Grid>
      </Grid>

      <Divider sx={{ my: 3 }} />

      <Typography variant="h6" gutterBottom>
        How it works:
      </Typography>
      
      <Box component="ol" sx={{ pl: 2 }}>
        <li>
          <Typography variant="body2" paragraph>
            The VerifiableLogo component creates a mock resolver using createDefaultMockResolver()
          </Typography>
        </li>
        <li>
          <Typography variant="body2" paragraph>
            It resolves the logo from the DLR URI: did:cheqd:testnet:asset-registry#openverifiable-logo
          </Typography>
        </li>
        <li>
          <Typography variant="body2" paragraph>
            The logo data is verified and loaded as an image from the trusted registry
          </Typography>
        </li>
        <li>
          <Typography variant="body2" paragraph>
            If verification fails, it shows an error state with a warning icon
          </Typography>
        </li>
        <li>
          <Typography variant="body2" paragraph>
            The logo can be configured as a link to home or as a standalone image
          </Typography>
        </li>
      </Box>

      <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
        This ensures that the logo displayed on the site is always the authentic, verified logo
        from the OpenVerifiable registry, providing trust and authenticity to users.
      </Typography>
    </Box>
  );
};

export default LogoDemo;
