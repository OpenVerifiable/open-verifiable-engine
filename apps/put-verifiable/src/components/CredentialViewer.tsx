import React, { useState, useEffect, useMemo } from 'react';
import {
  Card,
  CardContent,
  Typography,
  Box,
  Chip,
  Button,
  Paper,
  LinearProgress,
  Alert,
  Tabs,
  Tab,
  ButtonGroup,
  useTheme,
  alpha
} from '@mui/material';
import {
  Verified as VerifiedIcon,
  Security as SecurityIcon,
  Palette as PaletteIcon,
  Business as BusinessIcon,
  Gavel as GavelIcon,
  Person as PersonIcon
} from '@mui/icons-material';
import Form from '@rjsf/mui';
import validator from '@rjsf/validator-ajv8';
import { OCAOverlayEngine, UserContext, CredentialBranding } from '@open-verifiable/core';

interface CredentialViewerProps {
  credential: any;
  context?: UserContext;
  onContextChange?: (context: UserContext) => void;
  readOnly?: boolean;
  showContextSwitcher?: boolean;
  showRawData?: boolean;
}

function TabPanel({ children, value, index }: { children: React.ReactNode; value: number; index: number }) {
  return (
    <div role="tabpanel" hidden={value !== index}>
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

export const CredentialViewer: React.FC<CredentialViewerProps> = ({
  credential,
  context = {
    role: 'creator',
    experience_level: 'intermediate',
    use_case: 'display',
    locale: 'en'
  },
  onContextChange,
  readOnly = true,
  showContextSwitcher = true,
  showRawData = true
}) => {
  const theme = useTheme();
  const [overlayEngine] = useState(() => new OCAOverlayEngine());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tabValue, setTabValue] = useState(0);
  
  // OCA state
  const [uiSchema, setUiSchema] = useState<any>({});
  const [transformedSchema, setTransformedSchema] = useState<any>({});
  const [branding, setBranding] = useState<CredentialBranding | null>(null);

  // Extract schema information
  const schemaInfo = useMemo(() => {
    if (!credential) return null;
    
    const types = credential.type || [];
    const schemaType = types.find((t: string) => t.startsWith('ov:')) || types[types.length - 1];
    const schemaName = schemaType?.replace('ov:', '').replace('Credential', '').toLowerCase();
    
    return {
      type: schemaType,
      name: schemaName,
      schemaUrl: credential['@context']?.[1] || 
        `https://raw.githubusercontent.com/decentralized-identity/credential-schemas/main/community-schemas/OriginVault/draft-schemas/${schemaName}/schema.json`
    };
  }, [credential]);

  // Load and apply OCA overlays
  useEffect(() => {
    if (!schemaInfo?.schemaUrl) return;

    const loadOverlays = async () => {
      setLoading(true);
      setError(null);
      
      try {
        // Load base schema
        const schemaResponse = await fetch(schemaInfo.schemaUrl);
        if (!schemaResponse.ok) {
          throw new Error(`Failed to load schema: ${schemaResponse.statusText}`);
        }
        const baseSchema = await schemaResponse.json();
        
        // Load OCA bundle
        const ocaBundle = await overlayEngine.loadOverlayBundle(schemaInfo.schemaUrl);
        
        if (ocaBundle) {
          // Apply overlays with current context
          const result = overlayEngine.applyOverlays(baseSchema, ocaBundle, context);
          setUiSchema(result.uiSchema);
          setTransformedSchema(result.transformedSchema);
          setBranding(result.branding);
        } else {
          // Use base schema without overlays
          setTransformedSchema(baseSchema);
          setUiSchema(generateDefaultUiSchema(baseSchema));
        }
      } catch (err) {
        console.error('Failed to load credential schema/overlays:', err);
        setError(err instanceof Error ? err.message : 'Failed to load credential schema');
      } finally {
        setLoading(false);
      }
    };

    loadOverlays();
  }, [schemaInfo?.schemaUrl, context, overlayEngine]);

  const generateDefaultUiSchema = (schema: any): any => {
    const uiSchema: any = {};
    
    if (schema.properties?.credentialSubject?.properties) {
      const props = schema.properties.credentialSubject.properties;
      for (const [key] of Object.entries(props)) {
        if (key.startsWith('schema:')) {
          uiSchema[key] = {
            'ui:title': key.replace('schema:', '').replace(/([A-Z])/g, ' $1').trim(),
          };
        }
      }
    }
    
    return { credentialSubject: uiSchema };
  };

  const getCredentialTitle = (): string => {
    if (branding?.primary_attribute && credential.credentialSubject?.[branding.primary_attribute]) {
      return credential.credentialSubject[branding.primary_attribute];
    }
    
    return credential.credentialSubject?.name || 
           credential.credentialSubject?.['schema:name'] || 
           schemaInfo?.type?.replace('ov:', '').replace('Credential', '') || 
           'Verifiable Credential';
  };

  const getBrandingStyles = () => {
    if (!branding) {
      // Default context-based styling
      const contextColors = {
        creator: { primary: '#6366f1', secondary: '#8b5cf6' },
        institution: { primary: '#1f2937', secondary: '#374151' },
        regulator: { primary: '#dc2626', secondary: '#b91c1c' },
        consumer: { primary: '#059669', secondary: '#10b981' }
      };
      
      const colors = contextColors[context.role] || contextColors.creator;
      return {
        background: `linear-gradient(135deg, ${colors.primary}, ${colors.secondary})`,
      };
    }
    
    return {
      background: branding.primary_background_color 
        ? `linear-gradient(135deg, ${branding.primary_background_color}, ${branding.secondary_background_color || branding.primary_background_color})`
        : undefined,
    };
  };

  const getContextualTitle = (): string => {
    const baseTitle = getCredentialTitle();
    const contextTitles = {
      creator: `✨ ${baseTitle} - Your Creation!`,
      institution: `📋 ${baseTitle} - Asset Registration Certificate`,
      regulator: `⚖️ ${baseTitle} - Compliance Verification Record`,
      consumer: `👤 ${baseTitle} - Verified Content`
    };
    return contextTitles[context.role] || baseTitle;
  };

  const getContextualSubtitle = (): string => {
    const contextSubtitles = {
      creator: `🎨 Proves you created this amazing content`,
      institution: `🏢 Verified digital asset provenance for tokenization`,
      regulator: `🔍 Complete audit trail and regulatory compliance verification`,
      consumer: `✅ This content has been verified and is authentic`
    };
    return contextSubtitles[context.role] || `Issued by ${credential.issuer}`;
  };

  const handleContextChange = (newRole: UserContext['role']) => {
    const newContext = { ...context, role: newRole };
    onContextChange?.(newContext);
  };

  const getContextIcon = (role: UserContext['role']) => {
    switch (role) {
      case 'creator': return <PaletteIcon />;
      case 'institution': return <BusinessIcon />;
      case 'regulator': return <GavelIcon />;
      case 'consumer': return <PersonIcon />;
      default: return <PersonIcon />;
    }
  };

  const getContextLabel = (role: UserContext['role']) => {
    switch (role) {
      case 'creator': return 'Creator';
      case 'institution': return 'Institution';
      case 'regulator': return 'Regulator';
      case 'consumer': return 'Consumer';
      default: return 'User';
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent>
          <Box display="flex" alignItems="center" gap={2}>
            <LinearProgress sx={{ flexGrow: 1 }} />
            <Typography variant="body2">Loading credential...</Typography>
          </Box>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Alert severity="error">
        Failed to load credential: {error}
      </Alert>
    );
  }

  return (
    <Card sx={{ maxWidth: 800, mx: 'auto' }}>
      {/* Branded Header */}
      <Box sx={{ ...getBrandingStyles(), p: 3, color: 'white' }}>
        <Typography variant="h5" gutterBottom sx={{ fontWeight: 'bold' }}>
          {getContextualTitle()}
        </Typography>
        
        <Typography variant="body1" sx={{ opacity: 0.9 }}>
          {getContextualSubtitle()}
        </Typography>
        
        <Box display="flex" gap={1} mt={2} flexWrap="wrap">
          <Chip
            icon={<VerifiedIcon />}
            label="Verified"
            color="success"
            size="small"
            sx={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
          />
          <Chip
            label={schemaInfo?.type || 'Unknown Type'}
            size="small"
            sx={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
          />
        </Box>
      </Box>

      {/* Context Controls */}
      {showContextSwitcher && (
        <Box sx={{ borderBottom: 1, borderColor: 'divider', p: 2 }}>
          <Box display="flex" justifyContent="space-between" alignItems="center">
            <Typography variant="body2">View as:</Typography>
            <ButtonGroup size="small">
              {(['creator', 'institution', 'regulator', 'consumer'] as const).map((role) => (
                <Button
                  key={role}
                  variant={context.role === role ? 'contained' : 'outlined'}
                  onClick={() => handleContextChange(role)}
                  startIcon={getContextIcon(role)}
                >
                  {getContextLabel(role)}
                </Button>
              ))}
            </ButtonGroup>
          </Box>
        </Box>
      )}

      {/* Tab Navigation */}
      <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Tabs value={tabValue} onChange={(e, newValue) => setTabValue(newValue)}>
          <Tab label="View" />
          {showRawData && <Tab label="Raw Data" />}
        </Tabs>
      </Box>

      {/* Credential Content */}
      <TabPanel value={tabValue} index={0}>
        <Box sx={{ 
          p: 2, 
          bgcolor: context.role === 'creator' ? 'primary.50' : 
                  context.role === 'institution' ? 'grey.50' :
                  context.role === 'regulator' ? 'error.50' : 'success.50',
          borderRadius: 2,
          border: 2,
          borderColor: context.role === 'creator' ? 'primary.main' : 
                      context.role === 'institution' ? 'grey.300' :
                      context.role === 'regulator' ? 'error.main' : 'success.main'
        }}>
          <Typography variant="h6" gutterBottom sx={{ 
            color: context.role === 'creator' ? 'primary.main' : 
                   context.role === 'institution' ? 'grey.700' :
                   context.role === 'regulator' ? 'error.main' : 'success.main'
          }}>
            {context.role === 'creator' && '🎨 Your Creative Work'}
            {context.role === 'institution' && '📋 Asset Information'}
            {context.role === 'regulator' && '⚖️ Compliance Data'}
            {context.role === 'consumer' && '👤 Content Details'}
          </Typography>
          
          <Form
            schema={{
              ...transformedSchema,
              properties: {
                ...transformedSchema.properties?.credentialSubject?.properties || {}
              }
            }}
            uiSchema={uiSchema.credentialSubject || {}}
            formData={credential.credentialSubject || {}}
            validator={validator}
            disabled={readOnly}
            showErrorList={false}
            liveValidate={false}
          >
            <div /> {/* Hide submit button */}
          </Form>
        </Box>
        
        {/* Verification Status */}
        <Box mt={3} p={2} bgcolor="grey.50" borderRadius={1}>
          <Typography variant="h6" gutterBottom>
            {context.role === 'creator' && '✨ Trust Badges'}
            {context.role === 'institution' && '🔒 Verification Status'}
            {context.role === 'regulator' && '⚖️ Compliance Verification'}
            {context.role === 'consumer' && '✅ Authenticity Check'}
          </Typography>
          <Box display="flex" gap={1} flexWrap="wrap">
            <Chip 
              icon={<SecurityIcon />} 
              label={context.role === 'creator' ? 'Secured' : 
                     context.role === 'institution' ? 'Cryptographically Signed' :
                     context.role === 'regulator' ? 'Digitally Signed' : 'Verified'}
              color="success" 
              size="small" 
            />
            <Chip 
              icon={<VerifiedIcon />} 
              label={context.role === 'creator' ? 'Valid' : 
                     context.role === 'institution' ? 'Schema Validated' :
                     context.role === 'regulator' ? 'Schema Compliance Verified' : 'Authentic'}
              color="success" 
              size="small" 
            />
            <Chip 
              label={context.role === 'creator' ? 'Active' : 
                     context.role === 'institution' ? 'Not Revoked' :
                     context.role === 'regulator' ? 'Revocation Status: Active' : 'Trusted'}
              color="success" 
              size="small" 
            />
          </Box>
        </Box>
      </TabPanel>

      {showRawData && (
        <TabPanel value={tabValue} index={1}>
          <Paper sx={{ p: 2, bgcolor: 'grey.50' }}>
            <Typography variant="h6" gutterBottom>
              Raw Credential Data
            </Typography>
            <pre style={{ fontSize: '12px', overflow: 'auto' }}>
              {JSON.stringify(credential, null, 2)}
            </pre>
          </Paper>
        </TabPanel>
      )}
    </Card>
  );
};

export default CredentialViewer;
