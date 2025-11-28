import React, { useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  TextField,
  Button,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Switch,
  FormControlLabel,
  Divider,
  Alert,
  Chip,
  Paper,
} from '@mui/material';
import {
  Palette as PaletteIcon,
  Science as TestIcon,
  CheckCircle as CheckIcon,
  Warning as WarningIcon,
} from '@mui/icons-material';
import { AccessibilityWrapper } from './AccessibilityWrapper';
import { getContrastRatio, meetsContrastStandard, getAccessibleTextColor } from '../utils/contrastUtils';

interface TestResult {
  ratio: number;
  meetsAA: boolean;
  meetsAAA: boolean;
  recommendation: string;
  colors: {
    foreground: string;
    background: string;
    recommended: string;
  };
}

/**
 * Interactive accessibility testing component for debugging color contrast issues.
 * Perfect for testing the sunset warm theme and other accessibility concerns.
 */
export const AccessibilityTester: React.FC = () => {
  const [foregroundColor, setForegroundColor] = useState('#7c2d12');
  const [backgroundColor, setBackgroundColor] = useState('#1e1e1e');
  const [textSize, setTextSize] = useState<'normal' | 'large'>('normal');
  const [level, setLevel] = useState<'AA' | 'AAA'>('AA');
  const [showWrapper, setShowWrapper] = useState(true);
  const [testResult, setTestResult] = useState<TestResult | null>(null);

  // Predefined color pairs for quick testing
  const testColorPairs = [
    {
      name: 'Sunset Warm (Problem)',
      foreground: '#7c2d12',
      background: '#1e1e1e',
      description: 'Dark background with sunset warm text',
    },
    {
      name: 'Sunset Warm (Fixed)',
      foreground: '#ffffff',
      background: '#c2410c',
      description: 'White text on sunset background',
    },
    {
      name: 'Forest Green',
      foreground: '#ffffff',
      background: '#166534',
      description: 'White text on forest green',
    },
    {
      name: 'High Contrast',
      foreground: '#000000',
      background: '#ffffff',
      description: 'Black text on white background',
    },
    {
      name: 'Low Contrast (Problem)',
      foreground: '#888888',
      background: '#999999',
      description: 'Similar gray colors',
    },
  ];

  const runContrastTest = () => {
    const ratio = getContrastRatio(foregroundColor, backgroundColor);
    const meetsAA = meetsContrastStandard(foregroundColor, backgroundColor, 'AA', textSize);
    const meetsAAA = meetsContrastStandard(foregroundColor, backgroundColor, 'AAA', textSize);
    const recommendation = getAccessibleTextColor(backgroundColor);

    setTestResult({
      ratio,
      meetsAA,
      meetsAAA,
      recommendation,
      colors: {
        foreground: foregroundColor,
        background: backgroundColor,
        recommended: recommendation,
      },
    });
  };

  const loadColorPair = (pair: typeof testColorPairs[0]) => {
    setForegroundColor(pair.foreground);
    setBackgroundColor(pair.background);
  };

  const getContrastStatus = (result: TestResult) => {
    if (result.meetsAAA) return { status: 'excellent', color: 'success', icon: <CheckIcon /> };
    if (result.meetsAA) return { status: 'good', color: 'success', icon: <CheckIcon /> };
    if (result.ratio >= 3) return { status: 'poor', color: 'warning', icon: <WarningIcon /> };
    return { status: 'fail', color: 'error', icon: <WarningIcon /> };
  };

  React.useEffect(() => {
    runContrastTest();
  }, [foregroundColor, backgroundColor, textSize]);

  return (
    <Box sx={{ p: 3, maxWidth: 1200, mx: 'auto' }}>
      <Typography variant="h4" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <TestIcon color="primary" />
        Accessibility Tester
      </Typography>
      
      <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
        Test color combinations for accessibility compliance and debug contrast issues.
        Perfect for fixing theme problems like the sunset warm navigation drawer.
      </Typography>

      <Grid container spacing={3}>
        {/* Controls */}
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Color Testing Controls
              </Typography>

              {/* Color Inputs */}
              <Box sx={{ mb: 3 }}>
                <TextField
                  fullWidth
                  label="Foreground Color (Text)"
                  value={foregroundColor}
                  onChange={(e) => setForegroundColor(e.target.value)}
                  type="color"
                  sx={{ mb: 2 }}
                  InputProps={{
                    startAdornment: (
                      <Box
                        sx={{
                          width: 20,
                          height: 20,
                          backgroundColor: foregroundColor,
                          border: '1px solid #ccc',
                          borderRadius: 1,
                          mr: 1,
                        }}
                      />
                    ),
                  }}
                />
                
                <TextField
                  fullWidth
                  label="Background Color"
                  value={backgroundColor}
                  onChange={(e) => setBackgroundColor(e.target.value)}
                  type="color"
                  InputProps={{
                    startAdornment: (
                      <Box
                        sx={{
                          width: 20,
                          height: 20,
                          backgroundColor: backgroundColor,
                          border: '1px solid #ccc',
                          borderRadius: 1,
                          mr: 1,
                        }}
                      />
                    ),
                  }}
                />
              </Box>

              {/* Test Settings */}
              <FormControl fullWidth sx={{ mb: 2 }}>
                <InputLabel>Text Size</InputLabel>
                <Select
                  value={textSize}
                  onChange={(e) => setTextSize(e.target.value as 'normal' | 'large')}
                  label="Text Size"
                >
                  <MenuItem value="normal">Normal (≥4.5:1)</MenuItem>
                  <MenuItem value="large">Large (≥3:1)</MenuItem>
                </Select>
              </FormControl>

              <FormControl fullWidth sx={{ mb: 2 }}>
                <InputLabel>WCAG Level</InputLabel>
                <Select
                  value={level}
                  onChange={(e) => setLevel(e.target.value as 'AA' | 'AAA')}
                  label="WCAG Level"
                >
                  <MenuItem value="AA">AA (Standard)</MenuItem>
                  <MenuItem value="AAA">AAA (Enhanced)</MenuItem>
                </Select>
              </FormControl>

              <FormControlLabel
                control={
                  <Switch
                    checked={showWrapper}
                    onChange={(e) => setShowWrapper(e.target.checked)}
                  />
                }
                label="Show Accessibility Wrapper"
              />

              <Divider sx={{ my: 2 }} />

              {/* Quick Test Pairs */}
              <Typography variant="subtitle2" gutterBottom>
                Quick Test Pairs
              </Typography>
              {testColorPairs.map((pair, index) => (
                <Button
                  key={index}
                  fullWidth
                  variant="outlined"
                  size="small"
                  onClick={() => loadColorPair(pair)}
                  sx={{ mb: 1, textAlign: 'left', justifyContent: 'flex-start' }}
                >
                  <Box>
                    <Typography variant="caption" display="block">
                      {pair.name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {pair.description}
                    </Typography>
                  </Box>
                </Button>
              ))}
            </CardContent>
          </Card>
        </Grid>

        {/* Test Results */}
        <Grid item xs={12} md={8}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Contrast Test Results
              </Typography>

              {testResult && (
                <>
                  {/* Visual Preview */}
                  <Paper
                    elevation={2}
                    sx={{
                      p: 3,
                      mb: 3,
                      backgroundColor: backgroundColor,
                      color: foregroundColor,
                      border: '1px solid #ccc',
                      position: 'relative',
                    }}
                  >
                    {showWrapper ? (
                      <AccessibilityWrapper
                        enabled={true}
                        showInlineWarnings={true}
                        showPanel={false}
                        testBackgroundColor={backgroundColor}
                        testTextColor={foregroundColor}
                        level={level}
                        textSize={textSize}
                        label="Test Preview"
                      >
                        <Typography variant="h5" gutterBottom>
                          Sample Heading Text
                        </Typography>
                        <Typography variant="body1" gutterBottom>
                          This is sample body text to test readability and contrast.
                          The quick brown fox jumps over the lazy dog.
                        </Typography>
                        <Typography variant="body2">
                          Smaller text should also be legible and meet accessibility standards.
                        </Typography>
                      </AccessibilityWrapper>
                    ) : (
                      <>
                        <Typography variant="h5" gutterBottom>
                          Sample Heading Text
                        </Typography>
                        <Typography variant="body1" gutterBottom>
                          This is sample body text to test readability and contrast.
                          The quick brown fox jumps over the lazy dog.
                        </Typography>
                        <Typography variant="body2">
                          Smaller text should also be legible and meet accessibility standards.
                        </Typography>
                      </>
                    )}
                  </Paper>

                  {/* Detailed Results */}
                  <Grid container spacing={2}>
                    <Grid item xs={12} sm={6}>
                      <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" gutterBottom>
                          Contrast Ratio
                        </Typography>
                        <Chip
                          label={`${testResult.ratio.toFixed(2)}:1`}
                          color={getContrastStatus(testResult).color as any}
                          icon={getContrastStatus(testResult).icon}
                          size="medium"
                        />
                      </Box>
                    </Grid>

                    <Grid item xs={12} sm={6}>
                      <Box sx={{ mb: 2 }}>
                        <Typography variant="subtitle2" gutterBottom>
                          WCAG Compliance
                        </Typography>
                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                          <Chip
                            label="AA"
                            color={testResult.meetsAA ? 'success' : 'error'}
                            variant={testResult.meetsAA ? 'filled' : 'outlined'}
                            size="small"
                          />
                          <Chip
                            label="AAA"
                            color={testResult.meetsAAA ? 'success' : 'error'}
                            variant={testResult.meetsAAA ? 'filled' : 'outlined'}
                            size="small"
                          />
                        </Box>
                      </Box>
                    </Grid>

                    <Grid item xs={12}>
                      {!testResult.meetsAA && (
                        <Alert severity="warning" sx={{ mb: 2 }}>
                          <Typography variant="body2" gutterBottom>
                            <strong>Accessibility Issue:</strong> This color combination does not meet WCAG AA standards.
                          </Typography>
                          <Typography variant="body2">
                            <strong>Recommendation:</strong> Use {testResult.recommendation} for text color instead.
                          </Typography>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }}>
                            <Typography variant="caption">Better combination:</Typography>
                            <Box
                              sx={{
                                width: 16,
                                height: 16,
                                backgroundColor: testResult.recommendation,
                                border: '1px solid #ccc',
                              }}
                            />
                            <Typography variant="caption">on</Typography>
                            <Box
                              sx={{
                                width: 16,
                                height: 16,
                                backgroundColor: backgroundColor,
                                border: '1px solid #ccc',
                              }}
                            />
                            <Typography variant="caption">
                              ({getContrastRatio(testResult.recommendation, backgroundColor).toFixed(2)}:1)
                            </Typography>
                          </Box>
                        </Alert>
                      )}

                      {testResult.meetsAA && (
                        <Alert severity="success">
                          <Typography variant="body2">
                            ✅ This color combination meets accessibility standards!
                          </Typography>
                        </Alert>
                      )}
                    </Grid>
                  </Grid>
                </>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default AccessibilityTester;
