import React, { useState } from 'react';
import {
  Box,
  Typography,
  Button,
  Card,
  CardContent,
  Grid,
  Alert,
  Switch,
  FormControlLabel,
  Chip,
} from '@mui/material';
import { AccessibilityWrapper } from './AccessibilityWrapper';
import { AccessibilityTester } from './AccessibilityTester';
import { AccessibleText } from './AccessibleText';

/**
 * Demonstration component showing how to use the accessibility components
 * to test and fix color contrast issues like the sunset warm theme problem.
 */
export const AccessibilityDemo: React.FC = () => {
  const [showTester, setShowTester] = useState(false);
  const [enableWrapper, setEnableWrapper] = useState(true);

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom>
        Accessibility Component Demo
      </Typography>
      
      <Typography variant="body1" paragraph>
        This demo shows how to use the new accessibility components to test and fix
        color contrast issues, particularly useful for debugging theme problems like
        the sunset warm navigation drawer.
      </Typography>

      <Alert severity="info" sx={{ mb: 3 }}>
        <Typography variant="body2">
          💡 The AccessibilityWrapper automatically detects contrast issues and provides
          real-time feedback. Perfect for debugging the sunset warm theme's dark mode navigation!
        </Typography>
      </Alert>

      {/* Controls */}
      <Box sx={{ mb: 3, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        <FormControlLabel
          control={
            <Switch
              checked={enableWrapper}
              onChange={(e) => setEnableWrapper(e.target.checked)}
            />
          }
          label="Enable Accessibility Wrapper"
        />
        
        <Button
          variant="outlined"
          onClick={() => setShowTester(!showTester)}
        >
          {showTester ? 'Hide' : 'Show'} Accessibility Tester
        </Button>
      </Box>

      {/* Full Accessibility Tester */}
      {showTester && (
        <Box sx={{ mb: 4 }}>
          <AccessibilityTester />
        </Box>
      )}

      {/* Demo Examples */}
      <Typography variant="h5" gutterBottom sx={{ mt: 4 }}>
        Example Components with Accessibility Monitoring
      </Typography>

      <Grid container spacing={3}>
        {/* Good Contrast Example */}
        <Grid item xs={12} md={6}>
          <AccessibilityWrapper
            enabled={enableWrapper}
            showInlineWarnings={true}
            label="Good Contrast Card"
            level="AA"
          >
            <Card sx={{ backgroundColor: '#166534', color: '#ffffff' }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  ✅ Good Contrast
                </Typography>
                <Typography variant="body2">
                  This card uses white text on a dark green background,
                  providing excellent contrast (Forest Green theme style).
                </Typography>
                <Button variant="contained" sx={{ mt: 2, backgroundColor: '#22c55e' }}>
                  Action Button
                </Button>
              </CardContent>
            </Card>
          </AccessibilityWrapper>
        </Grid>

        {/* Poor Contrast Example (Sunset Warm Problem) */}
        <Grid item xs={12} md={6}>
          <AccessibilityWrapper
            enabled={enableWrapper}
            showInlineWarnings={true}
            label="Poor Contrast Card (Sunset Warm Issue)"
            level="AA"
            testBackgroundColor="#1e1e1e"
            testTextColor="#fed7aa"
          >
            <Card sx={{ backgroundColor: '#1e1e1e', color: '#fed7aa' }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  ⚠️ Poor Contrast
                </Typography>
                <Typography variant="body2">
                  This demonstrates the sunset warm theme's navigation drawer problem:
                  light orange text on dark background has insufficient contrast.
                </Typography>
                <Button variant="contained" sx={{ mt: 2, backgroundColor: '#ea580c' }}>
                  Hard to See
                </Button>
              </CardContent>
            </Card>
          </AccessibilityWrapper>
        </Grid>

        {/* Auto-Fixed Example */}
        <Grid item xs={12} md={6}>
          <AccessibilityWrapper
            enabled={enableWrapper}
            showInlineWarnings={true}
            autoFix={true}
            label="Auto-Fixed Card"
            level="AA"
            testBackgroundColor="#c2410c"
          >
            <Card sx={{ backgroundColor: '#c2410c' }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  🔧 Auto-Fixed
                </Typography>
                <Typography variant="body2">
                  This card automatically fixes text color to ensure sufficient contrast.
                  The AccessibilityWrapper applies the recommended color.
                </Typography>
                <Button variant="contained" sx={{ mt: 2, backgroundColor: '#ea580c' }}>
                  Readable Button
                </Button>
              </CardContent>
            </Card>
          </AccessibilityWrapper>
        </Grid>

        {/* AccessibleText Example */}
        <Grid item xs={12} md={6}>
          <Card sx={{ backgroundColor: '#ec4899' }}>
            <CardContent>
              <AccessibleText
                backgroundColor="#ec4899"
                level="AA"
                fallbackColor="#ffffff"
              >
                <Typography variant="h6" gutterBottom>
                  🎯 AccessibleText Component
                </Typography>
                <Typography variant="body2">
                  This uses the AccessibleText component which automatically
                  chooses the best text color for the given background.
                </Typography>
              </AccessibleText>
              <Button variant="contained" sx={{ mt: 2, backgroundColor: '#be185d' }}>
                <AccessibleText backgroundColor="#be185d">
                  Smart Text Color
                </AccessibleText>
              </Button>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Usage Instructions */}
      <Box sx={{ mt: 4 }}>
        <Typography variant="h5" gutterBottom>
          How to Use These Components
        </Typography>
        
        <Grid container spacing={2}>
          <Grid item xs={12} md={4}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="h6" gutterBottom color="primary">
                  AccessibilityWrapper
                </Typography>
                <Typography variant="body2" paragraph>
                  Wrap any component to monitor accessibility issues in real-time.
                  Shows inline warnings and detailed panel with recommendations.
                </Typography>
                <Chip label="Real-time monitoring" size="small" color="primary" />
              </CardContent>
            </Card>
          </Grid>
          
          <Grid item xs={12} md={4}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="h6" gutterBottom color="primary">
                  AccessibilityTester
                </Typography>
                <Typography variant="body2" paragraph>
                  Interactive tool for testing color combinations and debugging
                  contrast issues. Perfect for theme development.
                </Typography>
                <Chip label="Interactive testing" size="small" color="primary" />
              </CardContent>
            </Card>
          </Grid>
          
          <Grid item xs={12} md={4}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="h6" gutterBottom color="primary">
                  AccessibleText
                </Typography>
                <Typography variant="body2" paragraph>
                  Automatically ensures text has sufficient contrast by choosing
                  the best color for any background.
                </Typography>
                <Chip label="Auto-fix text" size="small" color="primary" />
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        <Alert severity="success" sx={{ mt: 3 }}>
          <Typography variant="body2">
            <strong>Perfect for debugging:</strong> Use these components to identify and fix
            accessibility issues like the sunset warm theme's navigation drawer contrast problem.
            The AccessibilityWrapper will immediately highlight issues and provide solutions!
          </Typography>
        </Alert>
      </Box>
    </Box>
  );
};

export default AccessibilityDemo;
