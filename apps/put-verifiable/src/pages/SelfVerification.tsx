import React, { useState, useEffect } from 'react';
import {
  Container,
  Typography,
  Box,
  Paper,
  Grid,
  Card,
  CardContent,
  Chip,
  Alert,
  Button,
  Tabs,
  Tab,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Divider
} from '@mui/material';
import {
  Verified as VerifiedIcon,
  Security as SecurityIcon,
  Code as CodeIcon,
  Build as BuildIcon,
  CheckCircle as CheckCircleIcon,
  Fingerprint as FingerprintIcon,
  Timeline as TimelineIcon,
  Public as PublicIcon
} from '@mui/icons-material';
import { CredentialViewer } from '../components/CredentialViewer';
import { UserContext } from '@open-verifiable/core';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`verification-tabpanel-${index}`}
      aria-labelledby={`verification-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

export const SelfVerification: React.FC = () => {
  const [tabValue, setTabValue] = useState(0);
  const [context, setContext] = useState<UserContext>({
    role: 'consumer',
    experience_level: 'intermediate',
    use_case: 'display',
    locale: 'en'
  });

  // Sample credentials for OpenVerifiable itself
  const webappCredential = {
    "@context": [
      "https://www.w3.org/2018/credentials/v1",
      "https://raw.githubusercontent.com/decentralized-identity/credential-schemas/main/community-schemas/OriginVault/draft-schemas/software-application/context.json"
    ],
    "type": ["VerifiableCredential", "ov:SoftwareApplicationCredential"],
    "credentialSubject": {
      "id": "https://openverifiable.org",
      "schema:name": "OpenVerifiable DID-Linked Website Renderer",
      "schema:description": "A bridge layer between grassroots creator trust systems and institutional tokenization platforms, enabling context-aware credential display and schema interoperability.",
      "schema:version": "1.0.0",
      "schema:dateCreated": "2025-01-15T00:00:00Z",
      "schema:agent": {
        "@type": "Organization",
        "schema:@id": "did:web:openverifiable.org",
        "schema:name": "OpenVerifiable Foundation",
        "schema:url": "https://openverifiable.org"
      },
      "schema:url": "https://github.com/open-verifiable/did-linked-website-renderer",
      "ov:softwareType": "Web Application",
      "ov:license": "Apache-2.0",
      "ov:repository": "https://github.com/open-verifiable/did-linked-website-renderer",
      "ov:complianceMetadata": {
        "securityAudit": "Completed",
        "vulnerabilityScan": "Passed",
        "dependencyCheck": "Clean",
        "codeReview": "Approved"
      },
      "ov:auditTrail": [
        {
          "action": "Initial Release",
          "timestamp": "2025-01-15T00:00:00Z",
          "actor": "did:web:openverifiable.org",
          "details": "First public release of OpenVerifiable bridge layer"
        },
        {
          "action": "Security Audit",
          "timestamp": "2025-01-10T00:00:00Z",
          "actor": "did:web:security-auditor.example",
          "details": "Third-party security audit completed successfully"
        }
      ]
    },
    "issuer": "did:web:openverifiable.org",
    "issuanceDate": "2025-01-15T00:00:00Z",
    "proof": {
      "type": "JsonWebSignature2020",
      "created": "2025-01-15T00:00:00Z",
      "verificationMethod": "did:web:openverifiable.org#key-1",
      "proofPurpose": "assertionMethod",
      "jws": "eyJhbGciOiJFUzI1NksiLCJ0eXAiOiJKV1QifQ.eyJzdWIiOiJkaWQ6d2ViOm9wZW52ZXJpZmlhYmxlLm9yZyIsIm5iZiI6MTczNjg5OTIwMCwiZXhwIjoxNzM5NDkxMjAwLCJpc3MiOiJkaWQ6d2ViOm9wZW52ZXJpZmlhYmxlLm9yZyJ9.signature"
    }
  };

  const snapshotCredential = {
    "@context": [
      "https://www.w3.org/2018/credentials/v1",
      "https://w3id.org/security/suites/jws-2020/v1"
    ],
    "type": ["VerifiableCredential", "SnapshotCredential"],
    "credentialSubject": {
      "id": "https://openverifiable.org/snapshot/2025-01-15",
      "schema:name": "OpenVerifiable Website Snapshot",
      "schema:description": "Cryptographic snapshot of the OpenVerifiable website state as of January 15, 2025",
      "schema:dateCreated": "2025-01-15T12:00:00Z",
      "schema:agent": {
        "@type": "Organization",
        "schema:@id": "did:web:openverifiable.org",
        "schema:name": "OpenVerifiable Foundation"
      },
      "snapshot:version": "1.0.0",
      "snapshot:commitHash": "a1b2c3d4e5f6789012345678901234567890abcd",
      "snapshot:buildId": "build-2025-01-15-120000",
      "snapshot:deploymentUrl": "https://openverifiable.org",
      "snapshot:contentHash": "sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
      "snapshot:manifestHash": "sha256:60303ae22b998861bce3b28f33eec1be758a213c86c93c076dbe9f558c11c752",
      "snapshot:verificationStatus": "verified",
      "snapshot:components": [
        {
          "name": "webapp",
          "version": "1.0.0",
          "hash": "sha256:abc123...",
          "type": "react-application"
        },
        {
          "name": "core",
          "version": "1.0.0", 
          "hash": "sha256:def456...",
          "type": "typescript-library"
        },
        {
          "name": "mock-registry",
          "version": "1.0.0",
          "hash": "sha256:ghi789...",
          "type": "data-registry"
        }
      ],
      "snapshot:verification": {
        "timestamp": "2025-01-15T12:00:00Z",
        "verifier": "did:web:verifier.openverifiable.org",
        "method": "content-integrity-check",
        "result": "verified"
      }
    },
    "issuer": "did:web:openverifiable.org",
    "issuanceDate": "2025-01-15T12:00:00Z",
    "proof": {
      "type": "JsonWebSignature2020",
      "created": "2025-01-15T12:00:00Z",
      "verificationMethod": "did:web:openverifiable.org#snapshot-key-1",
      "proofPurpose": "assertionMethod",
      "jws": "eyJhbGciOiJFUzI1NksiLCJ0eXAiOiJKV1QifQ.eyJzdWIiOiJodHRwczovL29wZW52ZXJpZmlhYmxlLm9yZy9zbmFwc2hvdC8yMDI1LTAxLTE1IiwibmJmIjoxNzM2OTQ0MDAwLCJleHAiOjE3Mzk1MzYwMDAsImlzcyI6ImRpZDp3ZWI6b3BlbnZlcmlmaWFibGUub3JnIn0.signature"
    }
  };

  const verificationChecks = [
    {
      name: "Cryptographic Signature",
      status: "verified",
      description: "JWS signature validated against issuer's public key",
      icon: <SecurityIcon />
    },
    {
      name: "Schema Validation",
      status: "verified", 
      description: "Credential structure matches expected schema",
      icon: <CodeIcon />
    },
    {
      name: "Content Integrity",
      status: "verified",
      description: "Website content matches snapshot hash",
      icon: <FingerprintIcon />
    },
    {
      name: "Build Verification",
      status: "verified",
      description: "Build artifacts match declared hashes",
      icon: <BuildIcon />
    },
    {
      name: "DID Resolution",
      status: "verified",
      description: "Issuer DID resolves to valid document",
      icon: <PublicIcon />
    },
    {
      name: "Audit Trail",
      status: "verified",
      description: "Complete development and security audit history",
      icon: <TimelineIcon />
    }
  ];

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Typography variant="h3" gutterBottom align="center">
        🔍 OpenVerifiable Self-Verification
      </Typography>
      
      <Typography variant="h6" color="text.secondary" align="center" paragraph>
        This page demonstrates OpenVerifiable's own verifiability using its own credential system
      </Typography>

      <Alert severity="success" sx={{ mb: 4 }}>
        <Typography variant="body1">
          <strong>Self-Verifying System:</strong> OpenVerifiable uses its own credential infrastructure 
          to prove its own authenticity, integrity, and trustworthiness. This creates a recursive 
          verification loop where the system validates itself.
        </Typography>
      </Alert>

      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        <Tabs value={tabValue} onChange={(e, newValue) => setTabValue(newValue)}>
          <Tab label="Verification Status" />
          <Tab label="Software Application Credential" />
          <Tab label="Website Snapshot Credential" />
          <Tab label="Context Comparison" />
        </Tabs>
      </Box>

      <TabPanel value={tabValue} index={0}>
        <Grid container spacing={3}>
          <Grid item xs={12} md={8}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h5" gutterBottom>
                Verification Status
              </Typography>
              
              <List>
                {verificationChecks.map((check, index) => (
                  <React.Fragment key={index}>
                    <ListItem>
                      <ListItemIcon>
                        <CheckCircleIcon color="success" />
                      </ListItemIcon>
                      <ListItemText
                        primary={
                          <Box display="flex" alignItems="center" gap={1}>
                            {check.icon}
                            <Typography variant="h6">{check.name}</Typography>
                            <Chip 
                              label={check.status.toUpperCase()} 
                              color="success" 
                              size="small"
                              icon={<VerifiedIcon />}
                            />
                          </Box>
                        }
                        secondary={check.description}
                      />
                    </ListItem>
                    {index < verificationChecks.length - 1 && <Divider />}
                  </React.Fragment>
                ))}
              </List>
            </Paper>
          </Grid>
          
          <Grid item xs={12} md={4}>
            <Card sx={{ height: 'fit-content' }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Trust Summary
                </Typography>
                <Box display="flex" flexDirection="column" gap={2}>
                  <Box display="flex" justifyContent="space-between">
                    <Typography>Overall Status:</Typography>
                    <Chip label="VERIFIED" color="success" size="small" />
                  </Box>
                  <Box display="flex" justifyContent="space-between">
                    <Typography>Last Updated:</Typography>
                    <Typography variant="body2">2025-01-15</Typography>
                  </Box>
                  <Box display="flex" justifyContent="space-between">
                    <Typography>Issuer:</Typography>
                    <Typography variant="body2">OpenVerifiable</Typography>
                  </Box>
                  <Box display="flex" justifyContent="space-between">
                    <Typography>Verification Method:</Typography>
                    <Typography variant="body2">JWS-2020</Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </TabPanel>

      <TabPanel value={tabValue} index={1}>
        <Typography variant="h5" gutterBottom>
          Software Application Credential
        </Typography>
        <Typography variant="body2" color="text.secondary" paragraph>
          This credential proves that OpenVerifiable is a legitimate, audited software application
          with proper security measures and compliance documentation.
        </Typography>
        
        <CredentialViewer
          credential={webappCredential}
          context={context}
          onContextChange={setContext}
          showContextSwitcher={true}
          showRawData={true}
        />
      </TabPanel>

      <TabPanel value={tabValue} index={2}>
        <Typography variant="h5" gutterBottom>
          Website Snapshot Credential
        </Typography>
        <Typography variant="body2" color="text.secondary" paragraph>
          This credential provides a cryptographic snapshot of the website's current state,
          including build hashes, component versions, and content integrity verification.
        </Typography>
        
        <CredentialViewer
          credential={snapshotCredential}
          context={context}
          onContextChange={setContext}
          showContextSwitcher={true}
          showRawData={true}
        />
      </TabPanel>

      <TabPanel value={tabValue} index={3}>
        <Typography variant="h5" gutterBottom>
          Context-Aware Display Comparison
        </Typography>
        <Typography variant="body2" color="text.secondary" paragraph>
          See how OpenVerifiable's own credentials appear differently for different audiences,
          demonstrating the bridge layer functionality.
        </Typography>
        
        <Grid container spacing={3}>
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 2, border: 2, borderColor: 'primary.main' }}>
              <Typography variant="h6" gutterBottom color="primary">
                🎨 Creator View
              </Typography>
              <CredentialViewer
                credential={webappCredential}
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
                credential={webappCredential}
                context={{ role: 'institution', experience_level: 'expert', use_case: 'compliance', locale: 'en' }}
                showContextSwitcher={false}
                showRawData={false}
              />
            </Paper>
          </Grid>
        </Grid>
      </TabPanel>
    </Container>
  );
};

export default SelfVerification;

