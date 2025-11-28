import React, { useState } from 'react';
import { Container, Typography, Box, Paper, Grid, Alert } from '@mui/material';
import { CredentialViewer } from '../components/CredentialViewer';
import { SchemaRegistry } from '../components/SchemaRegistry';
import { UserContext } from '@open-verifiable/core';

// Sample credentials for demonstration
const sampleCredentials = {
  contentRegistration: {
    "@context": [
      "https://www.w3.org/2018/credentials/v1",
      "https://raw.githubusercontent.com/decentralized-identity/credential-schemas/main/community-schemas/OriginVault/draft-schemas/content-registration/context.json"
    ],
    "type": ["VerifiableCredential", "ov:ContentRegistrationCredential"],
    "credentialSubject": {
      "id": "ipfs://bafkreiabcd1234...",
      "schema:identifier": {
        "schema:propertyID": "contentHash",
        "schema:value": "zQmXyZ789..."
      },
      "schema:dateCreated": "2025-09-12T10:30:00Z",
      "schema:agent": {
        "@type": "Person",
        "schema:@id": "did:web:alice.creator",
        "schema:name": "Alice Creator"
      },
      "schema:url": "https://example.com/my-artwork.jpg",
      "ov:softPerceptualHash": "soft_hash_abc123",
      "ov:mediumPerceptualHash": "medium_hash_def456",
      "ov:precisePerceptualHash": "precise_hash_ghi789"
    },
    "issuer": "did:web:originvault.box",
    "issuanceDate": "2025-09-12T10:31:00Z"
  },
  softwareApplication: {
    "@context": [
      "https://www.w3.org/2018/credentials/v1",
      "https://raw.githubusercontent.com/decentralized-identity/credential-schemas/main/community-schemas/OriginVault/draft-schemas/software-application/context.json"
    ],
    "type": ["VerifiableCredential", "ov:SoftwareApplicationCredential"],
    "credentialSubject": {
      "id": "did:web:myapp.example",
      "schema:name": "MyAwesomeApp",
      "schema:description": "A revolutionary web application for content creators",
      "schema:version": "1.2.3",
      "schema:dateCreated": "2025-09-12T10:30:00Z",
      "schema:agent": {
        "@type": "Organization",
        "schema:@id": "did:web:devteam.example",
        "schema:name": "DevTeam Inc."
      },
      "schema:url": "https://myapp.example.com",
      "ov:softwareType": "Web Application",
      "ov:license": "MIT",
      "ov:repository": "https://github.com/devteam/myapp",
      "ov:complianceMetadata": {
        "securityAudit": "passed",
        "vulnerabilityScan": "clean",
        "licenseCompliance": "verified"
      }
    },
    "issuer": "did:web:originvault.box",
    "issuanceDate": "2025-09-12T10:31:00Z"
  }
};

export const OCADemo: React.FC = () => {
  const [context, setContext] = useState<UserContext>({
    role: 'creator',
    experience_level: 'intermediate',
    use_case: 'display',
    locale: 'en'
  });

  const [selectedCredential, setSelectedCredential] = useState<keyof typeof sampleCredentials>('contentRegistration');

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Typography variant="h3" gutterBottom>
        🌉 OpenVerifiable OCA Bridge Demo
      </Typography>
      
      <Typography variant="h6" color="text.secondary" paragraph>
        Experience how the same credential appears differently for creators vs institutions,
        demonstrating OpenVerifiable's role as a bridge layer between ecosystems.
      </Typography>

      <Alert severity="info" sx={{ mb: 4 }}>
        <Typography variant="body2">
          <strong>Bridge Layer Concept:</strong> The same verifiable credential flows seamlessly between 
          grassroots creator systems (OriginVault) and institutional tokenization platforms, with 
          context-aware displays that adapt to each audience's needs and terminology.
        </Typography>
      </Alert>

      <Alert severity="success" sx={{ mb: 4 }}>
        <Typography variant="body2">
          <strong>Try it now:</strong> Switch between the different context buttons (Creator, Institution, Regulator, Consumer) 
          to see how the same credential transforms its display, field labels, and visual styling for each audience.
        </Typography>
      </Alert>

      <Grid container spacing={4}>
        {/* Credential Selection */}
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 3, height: 'fit-content' }}>
            <Typography variant="h6" gutterBottom>
              Select Credential Type
            </Typography>
            <Box display="flex" flexDirection="column" gap={2}>
              <Paper
                sx={{
                  p: 2,
                  cursor: 'pointer',
                  border: selectedCredential === 'contentRegistration' ? 2 : 1,
                  borderColor: selectedCredential === 'contentRegistration' ? 'primary.main' : 'divider',
                  bgcolor: selectedCredential === 'contentRegistration' ? 'primary.50' : 'background.paper'
                }}
                onClick={() => setSelectedCredential('contentRegistration')}
              >
                <Typography variant="subtitle1" gutterBottom>
                  Content Registration
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  "I created this content" → Asset provenance for tokenization
                </Typography>
              </Paper>
              
              <Paper
                sx={{
                  p: 2,
                  cursor: 'pointer',
                  border: selectedCredential === 'softwareApplication' ? 2 : 1,
                  borderColor: selectedCredential === 'softwareApplication' ? 'primary.main' : 'divider',
                  bgcolor: selectedCredential === 'softwareApplication' ? 'primary.50' : 'background.paper'
                }}
                onClick={() => setSelectedCredential('softwareApplication')}
              >
                <Typography variant="subtitle1" gutterBottom>
                  Software Application
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  "My app is verified" → Software supply chain compliance
                </Typography>
              </Paper>
            </Box>
          </Paper>
        </Grid>

        {/* Credential Viewer */}
        <Grid item xs={12} md={8}>
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom>
              Credential Display
            </Typography>
            <Typography variant="body2" color="text.secondary" paragraph>
              Switch between contexts to see how the same credential adapts its display
              for different user roles and use cases.
            </Typography>
            
            <CredentialViewer
              credential={sampleCredentials[selectedCredential]}
              context={context}
              onContextChange={setContext}
              showContextSwitcher={true}
              showRawData={true}
            />
          </Paper>
        </Grid>
      </Grid>

      {/* Side-by-Side Comparison */}
      <Box sx={{ mt: 6 }}>
        <Typography variant="h5" gutterBottom>
          Side-by-Side Context Comparison
        </Typography>
        <Typography variant="body2" color="text.secondary" paragraph>
          See how the same credential appears for different audiences simultaneously.
        </Typography>
        
        <Grid container spacing={3}>
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 2, border: 2, borderColor: 'primary.main' }}>
              <Typography variant="h6" gutterBottom color="primary">
                🎨 Creator View
              </Typography>
              <CredentialViewer
                credential={sampleCredentials[selectedCredential]}
                context={{ role: 'creator', experience_level: 'intermediate', use_case: 'display', locale: 'en' }}
                showContextSwitcher={false}
                showRawData={false}
              />
            </Paper>
          </Grid>
          
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 2, border: 2, borderColor: 'grey.500' }}>
              <Typography variant="h6" gutterBottom color="grey.700">
                🏢 Institution View
              </Typography>
              <CredentialViewer
                credential={sampleCredentials[selectedCredential]}
                context={{ role: 'institution', experience_level: 'expert', use_case: 'compliance', locale: 'en' }}
                showContextSwitcher={false}
                showRawData={false}
              />
            </Paper>
          </Grid>
        </Grid>
        
        <Grid container spacing={3} sx={{ mt: 2 }}>
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 2, border: 2, borderColor: 'error.main' }}>
              <Typography variant="h6" gutterBottom color="error">
                ⚖️ Regulator View
              </Typography>
              <CredentialViewer
                credential={sampleCredentials[selectedCredential]}
                context={{ role: 'regulator', experience_level: 'expert', use_case: 'compliance', locale: 'en' }}
                showContextSwitcher={false}
                showRawData={false}
              />
            </Paper>
          </Grid>
          
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 2, border: 2, borderColor: 'success.main' }}>
              <Typography variant="h6" gutterBottom color="success">
                👤 Consumer View
              </Typography>
              <CredentialViewer
                credential={sampleCredentials[selectedCredential]}
                context={{ role: 'consumer', experience_level: 'novice', use_case: 'display', locale: 'en' }}
                showContextSwitcher={false}
                showRawData={false}
              />
            </Paper>
          </Grid>
        </Grid>
      </Box>


      {/* Schema Registry */}
      <Box sx={{ mt: 6 }}>
        <Typography variant="h5" gutterBottom>
          Schema Registry
        </Typography>
        <Typography variant="body2" color="text.secondary" paragraph>
          Discover and preview OriginVault credential schemas with context-aware overlays.
        </Typography>
        
        <SchemaRegistry showPreview={true} />
      </Box>
    </Container>
  );
};

export default OCADemo;
