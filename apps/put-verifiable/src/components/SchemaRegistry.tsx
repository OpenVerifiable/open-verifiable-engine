import React, { useState, useEffect } from 'react';
import {
  Container,
  Typography,
  Grid,
  Paper,
  List,
  ListItem,
  ListItemText,
  ListItemButton,
  Box,
  Chip,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  IconButton,
  Alert,
  CircularProgress
} from '@mui/material';
import {
  Close as CloseIcon,
  Visibility as VisibilityIcon,
  Code as CodeIcon,
  Download as DownloadIcon
} from '@mui/icons-material';
import { CredentialViewer } from './CredentialViewer';
import { ContextSwitcher } from './ContextSwitcher';
import { UserContext, SchemaEntry, UseCase } from '@open-verifiable/core';

interface SchemaRegistryProps {
  onSchemaSelect?: (schema: SchemaEntry) => void;
  showPreview?: boolean;
}

export const SchemaRegistry: React.FC<SchemaRegistryProps> = ({
  onSchemaSelect,
  showPreview = true
}) => {
  const [schemas, setSchemas] = useState<SchemaEntry[]>([]);
  const [selectedSchema, setSelectedSchema] = useState<string | null>(null);
  const [sampleCredential, setSampleCredential] = useState<any>(null);
  const [context, setContext] = useState<UserContext>({
    role: 'creator',
    experience_level: 'intermediate',
    use_case: 'display',
    locale: 'en'
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadOriginVaultSchemas();
  }, []);

  const loadOriginVaultSchemas = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(
        'https://api.github.com/repos/decentralized-identity/credential-schemas/contents/community-schemas/OriginVault/draft-schemas'
      );
      
      if (!response.ok) {
        throw new Error(`Failed to fetch schemas: ${response.statusText}`);
      }

      const directories = await response.json();
      const schemaEntries = await Promise.all(
        directories
          .filter((item: any) => item.type === 'dir')
          .map(loadSchemaMetadata)
      );
      
      setSchemas(schemaEntries.filter(Boolean));
    } catch (err) {
      console.error('Failed to load schemas:', err);
      setError(err instanceof Error ? err.message : 'Failed to load schemas');
    } finally {
      setLoading(false);
    }
  };

  const loadSchemaMetadata = async (directory: any): Promise<SchemaEntry | null> => {
    const schemaName = directory.name;
    const baseUrl = `https://raw.githubusercontent.com/decentralized-identity/credential-schemas/main/community-schemas/OriginVault/draft-schemas/${schemaName}`;
    
    try {
      const [schema, readme, ocaBundle] = await Promise.all([
        fetch(`${baseUrl}/schema.json`).then(r => r.ok ? r.json() : null),
        fetch(`${baseUrl}/README.md`).then(r => r.ok ? r.text() : ''),
        fetch(`${baseUrl}/oca-bundle.json`).then(r => r.ok ? r.json() : null)
      ]);
      
      if (!schema) return null;

      return {
        name: schemaName,
        title: schema.title || formatSchemaName(schemaName),
        description: schema.description || extractDescriptionFromReadme(readme),
        category: 'OriginVault',
        version: 'draft',
        schemaUrl: `${baseUrl}/schema.json`,
        contextUrl: `${baseUrl}/context.json`,
        ocaBundleUrl: `${baseUrl}/oca-bundle.json`,
        exampleUrl: `${baseUrl}/example.json`,
        documentation: readme,
        useCases: extractUseCasesFromReadme(readme),
        supportedContexts: ocaBundle ? extractSupportedContexts(ocaBundle) : ['creator']
      };
    } catch (error) {
      console.warn(`Failed to load schema metadata for ${schemaName}:`, error);
      return null;
    }
  };

  const formatSchemaName = (name: string): string => {
    return name
      .split('-')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  const extractDescriptionFromReadme = (readme: string): string => {
    const lines = readme.split('\n');
    const descriptionLine = lines.find(line => 
      line.toLowerCase().includes('description') || 
      line.toLowerCase().includes('purpose')
    );
    return descriptionLine ? descriptionLine.replace(/^#+\s*/, '').trim() : 'No description available';
  };

  const extractUseCasesFromReadme = (readme: string): UseCase[] => {
    // Simple extraction - in a real implementation, this would be more sophisticated
    const useCases: UseCase[] = [
      {
        role: 'creator',
        description: 'Content creators can use this credential to prove ownership and authenticity',
        example: 'Upload content to OriginVault and receive a verifiable credential',
        benefits: ['Proof of creation', 'Content authenticity', 'Creator attribution']
      },
      {
        role: 'institution',
        description: 'Institutions can verify content provenance for compliance and tokenization',
        example: 'Validate content before tokenizing or licensing',
        benefits: ['Compliance verification', 'Asset provenance', 'Risk assessment']
      }
    ];
    return useCases;
  };

  const extractSupportedContexts = (ocaBundle: any): UserContext['role'][] => {
    const contexts: UserContext['role'][] = ['creator'];
    
    if (ocaBundle.overlays) {
      for (const overlay of ocaBundle.overlays) {
        if (overlay.type === 'spec/overlays/conditional/1.0' && overlay.conditional_overlay) {
          for (const condition of overlay.conditional_overlay) {
            if (condition.condition.includes('institution')) contexts.push('institution');
            if (condition.condition.includes('regulator')) contexts.push('regulator');
            if (condition.condition.includes('consumer')) contexts.push('consumer');
          }
        }
      }
    }
    
    return [...new Set(contexts)];
  };

  const handleSchemaSelect = (schemaName: string) => {
    setSelectedSchema(schemaName);
    onSchemaSelect?.(schemas.find(s => s.name === schemaName)!);
  };

  const handlePreviewCredential = async (schema: SchemaEntry) => {
    try {
      let sampleCredential;
      
      if (schema.exampleUrl) {
        const response = await fetch(schema.exampleUrl);
        if (response.ok) {
          sampleCredential = await response.json();
        }
      }
      
      if (!sampleCredential) {
        // Generate sample credential from schema
        sampleCredential = generateSampleCredential(schema);
      }
      
      setSampleCredential(sampleCredential);
    } catch (error) {
      console.error('Failed to load sample credential:', error);
    }
  };

  const generateSampleCredential = (schema: SchemaEntry): any => {
    return {
      "@context": [
        "https://www.w3.org/2018/credentials/v1",
        schema.contextUrl
      ],
      "type": ["VerifiableCredential", `ov:${formatSchemaName(schema.name)}Credential`],
      "credentialSubject": {
        "id": "did:example:creator",
        "schema:name": `Sample ${schema.title}`,
        "schema:dateCreated": new Date().toISOString(),
        "schema:agent": {
          "@type": "Person",
          "schema:name": "Sample Creator"
        }
      },
      "issuer": "did:web:originvault.box",
      "issuanceDate": new Date().toISOString()
    };
  };

  const getContextualDescription = (baseDescription: string): string => {
    switch (context.role) {
      case 'creator':
        return baseDescription.replace(/formal/gi, 'friendly')
                             .replace(/compliance/gi, 'verification')
                             .replace(/institution/gi, 'platform');
      case 'institution':
        return baseDescription.replace(/friendly/gi, 'formal')
                             .replace(/verification/gi, 'compliance')
                             .replace(/platform/gi, 'institution');
      case 'regulator':
        return baseDescription + ' Provides comprehensive audit trail and regulatory compliance features.';
      default:
        return baseDescription;
    }
  };

  const getUseCaseForContext = (useCases: UseCase[]): UseCase | null => {
    return useCases.find(uc => uc.role === context.role) || useCases[0] || null;
  };

  if (loading) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  if (error) {
    return (
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Alert severity="error">
          {error}
        </Alert>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Typography variant="h4" gutterBottom>
        Credential Schema Registry
      </Typography>
      
      <Typography variant="body1" color="text.secondary" paragraph>
        Discover and preview OriginVault credential schemas with context-aware overlays.
      </Typography>
      
      <Grid container spacing={3}>
        {/* Schema List */}
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 2, height: '600px', overflow: 'auto' }}>
            <Typography variant="h6" gutterBottom>
              Available Schemas
            </Typography>
            <List>
              {schemas.map((schema) => (
                <ListItem key={schema.name} disablePadding>
                  <ListItemButton
                    selected={selectedSchema === schema.name}
                    onClick={() => handleSchemaSelect(schema.name)}
                  >
                    <ListItemText
                      primary={schema.title}
                      secondary={
                        <Box>
                          <Typography variant="caption" display="block">
                            {schema.description}
                          </Typography>
                          <Chip
                            label={schema.category}
                            size="small"
                            color="primary"
                            sx={{ mt: 0.5 }}
                          />
                        </Box>
                      }
                    />
                  </ListItemButton>
                </ListItem>
              ))}
            </List>
          </Paper>
        </Grid>
        
        {/* Schema Details */}
        <Grid item xs={12} md={8}>
          {selectedSchema && (
            <SchemaDetails
              schema={schemas.find(s => s.name === selectedSchema)!}
              context={context}
              onContextChange={setContext}
              onPreviewCredential={handlePreviewCredential}
            />
          )}
        </Grid>
      </Grid>
      
      {/* Credential Preview Dialog */}
      {showPreview && (
        <Dialog
          open={!!sampleCredential}
          onClose={() => setSampleCredential(null)}
          maxWidth="md"
          fullWidth
        >
          <DialogTitle>
            Credential Preview
            <IconButton
              onClick={() => setSampleCredential(null)}
              sx={{ position: 'absolute', right: 8, top: 8 }}
            >
              <CloseIcon />
            </IconButton>
          </DialogTitle>
          <DialogContent>
            {sampleCredential && (
              <CredentialViewer
                credential={sampleCredential}
                context={context}
                onContextChange={setContext}
                readOnly={true}
              />
            )}
          </DialogContent>
        </Dialog>
      )}
    </Container>
  );
};

// Schema Details Component
const SchemaDetails: React.FC<{
  schema: SchemaEntry;
  context: UserContext;
  onContextChange: (context: UserContext) => void;
  onPreviewCredential: (schema: SchemaEntry) => void;
}> = ({ schema, context, onContextChange, onPreviewCredential }) => {
  const getUseCaseForContext = (useCases: UseCase[]): UseCase | null => {
    return useCases.find(uc => uc.role === context.role) || useCases[0] || null;
  };

  return (
    <Paper sx={{ p: 3, height: '100%' }}>
      {/* Schema Header */}
      <Box mb={3}>
        <Typography variant="h5" gutterBottom>
          {schema.title}
        </Typography>
        
        <Typography variant="body1" color="text.secondary" paragraph>
          {schema.description}
        </Typography>
        
        <Box display="flex" gap={1} mb={2}>
          <Chip label={schema.category} color="primary" size="small" />
          <Chip label={schema.version} variant="outlined" size="small" />
          <Chip 
            label={`${context.role} view`} 
            color="secondary" 
            size="small" 
          />
        </Box>
      </Box>
      
      {/* Context Switcher */}
      <Box mb={3}>
        <Typography variant="h6" gutterBottom>
          View Context
        </Typography>
        <ContextSwitcher context={context} onChange={onContextChange} />
      </Box>
      
      {/* Use Case for Current Context */}
      {getUseCaseForContext(schema.useCases) && (
        <Box mb={3}>
          <Typography variant="h6" gutterBottom>
            Use Case: {context.role}
          </Typography>
          <UseCaseCard useCase={getUseCaseForContext(schema.useCases)!} />
        </Box>
      )}
      
      {/* Actions */}
      <Box display="flex" gap={2}>
        <Button
          variant="contained"
          onClick={() => onPreviewCredential(schema)}
          startIcon={<VisibilityIcon />}
        >
          Preview Credential
        </Button>
        <Button
          variant="outlined"
          onClick={() => window.open(schema.schemaUrl, '_blank')}
          startIcon={<CodeIcon />}
        >
          View Schema
        </Button>
        <Button
          variant="outlined"
          onClick={() => {
            const link = document.createElement('a');
            link.href = schema.schemaUrl;
            link.download = `${schema.name}-schema.json`;
            link.click();
          }}
          startIcon={<DownloadIcon />}
        >
          Download
        </Button>
      </Box>
    </Paper>
  );
};

// Use Case Card Component
const UseCaseCard: React.FC<{ useCase: UseCase }> = ({ useCase }) => (
  <Paper sx={{ p: 2, bgcolor: 'grey.50' }}>
    <Typography variant="body1" paragraph>
      {useCase.description}
    </Typography>
    <Typography variant="body2" color="text.secondary" paragraph>
      <strong>Example:</strong> {useCase.example}
    </Typography>
    <Box>
      <Typography variant="body2" gutterBottom>
        <strong>Benefits:</strong>
      </Typography>
      <Box display="flex" gap={1} flexWrap="wrap">
        {useCase.benefits.map((benefit, index) => (
          <Chip key={index} label={benefit} size="small" variant="outlined" />
        ))}
      </Box>
    </Box>
  </Paper>
);

export default SchemaRegistry;

