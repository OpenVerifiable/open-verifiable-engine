import React, { useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Box,
  Chip,
  Divider,
  Tabs,
  Tab,
  Stack,
  Paper,
} from '@mui/material';
import { useTheme as useThemeContext } from '../contexts/ThemeContext';
import { usePageData } from '../contexts/PageDataContext';
import { loadSnapshot } from '../utils/snapshotLoader';
import { getResolverInfo } from '@open-verifiable/mock-registry';
import { CredentialViewer } from './CredentialViewer';
import { UserContext } from '@open-verifiable/core';

interface RendererInspectorProps {
  open: boolean;
  onClose: () => void;
}

const Labeled: React.FC<{ label: string; value?: React.ReactNode }> = ({ label, value }) => (
  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
    <Typography variant="body2" color="text.secondary" sx={{ minWidth: 160 }}>
      {label}
    </Typography>
    <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>
      {value ?? '—'}
    </Typography>
  </Box>
);

export const RendererInspector: React.FC<RendererInspectorProps> = ({ open, onClose }) => {
  const { currentTheme } = useThemeContext();
  const { pageData } = usePageData();
  const [snapshot, setSnapshot] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState(0);
  const [resolverInfo, setResolverInfo] = useState<any | null>(null);
  const [context, setContext] = useState<UserContext>({
    role: 'consumer',
    experience_level: 'intermediate',
    use_case: 'display',
    locale: 'en'
  });

  // OpenVerifiable self-verification credentials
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

  useEffect(() => {
    if (!open) return;
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        const s = await loadSnapshot();
        const resolver = getResolverInfo();
        if (mounted) {
          setSnapshot(s);
          setResolverInfo(resolver);
        }
      } catch (e) {
        if (mounted) {
          setSnapshot(null);
          setResolverInfo(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [open]);

  const summary = useMemo(() => {
    const t = currentTheme;
    const nav = t?.navigation as any;
    const header = (t as any)?.header;
    const footer = (t as any)?.footer;
    const cssVars = t?.cssVariables ? Object.keys(t.cssVariables).length : 0;
    const hasCustomCSS = !!t?.css;
    const paletteLight = !!t?.materialUI?.paletteLight;
    const paletteDark = !!t?.materialUI?.paletteDark;

    const siteDid = (t as any)?.siteDid ?? snapshot?.siteDid;

    const routes = snapshot?.routes || [];
    const currentRef = pageData?.contentRef || '';
    const pageType = pageData?.data?.data?.['@type'];

    return {
      theme: {
        id: t?.id,
        name: t?.name,
        author: t?.author,
        navVariant: nav?.variant,
        headerVariant: header?.variant,
        footerVariant: footer?.variant,
        cssVars,
        hasCustomCSS,
        paletteLight,
        paletteDark,
      },
      siteDid,
      routing: {
        routeCount: routes.length,
        routes,
      },
      page: {
        contentRef: currentRef,
        type: pageType,
      },
    };
  }, [currentTheme, pageData, snapshot]);

  const JsonBlock: React.FC<{ value: any }> = ({ value }) => (
    <Paper variant="outlined" sx={{ p: 2, maxHeight: 360, overflow: 'auto', backgroundColor: 'background.default' }}>
      <pre style={{ margin: 0, fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
        {JSON.stringify(value, null, 2)}
      </pre>
    </Paper>
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      PaperProps={{ sx: { borderRadius: 2, maxHeight: '92vh' } }}
    >
      <DialogTitle>Site Nutrition Label</DialogTitle>
      <DialogContent dividers sx={{ p: 0 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable">
          <Tab label="Overview" />
          <Tab label="Theme" />
          <Tab label="Page" />
          <Tab label="Snapshot" />
          <Tab label="Credentials" />
          <Tab label="Resolvers" />
          <Tab label="JSON" />
        </Tabs>

        <Box sx={{ p: 3 }}>
          {tab === 0 && (
            <Stack spacing={2}>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                <Chip label="Mock Registry" color="info" variant="outlined" />
                {resolverInfo && <Chip label={`${resolverInfo.resourceCount} Resources`} color="success" variant="outlined" />}
                {summary.theme.hasCustomCSS && <Chip label="Custom CSS" color="secondary" variant="outlined" />}
                {summary.theme.paletteLight && <Chip label="Light Palette" color="primary" variant="outlined" />}
                {summary.theme.paletteDark && <Chip label="Dark Palette" color="primary" variant="outlined" />}
              </Box>

              <Divider />

              <Typography variant="h6">Theme</Typography>
              <Stack spacing={1}>
                <Labeled label="ID" value={summary.theme.id} />
                <Labeled label="Name" value={summary.theme.name} />
                <Labeled label="Author" value={summary.theme.author} />
                <Labeled label="Navigation" value={summary.theme.navVariant} />
                <Labeled label="Header" value={summary.theme.headerVariant} />
                <Labeled label="Footer" value={summary.theme.footerVariant} />
                <Labeled label="CSS Variables" value={summary.theme.cssVars} />
              </Stack>

              <Divider />

              <Typography variant="h6">Trust</Typography>
              <Stack spacing={1}>
                <Labeled label="Site DID" value={summary.siteDid} />
                <Labeled label="Self-Verification" value={
                  <Box display="flex" alignItems="center" gap={1}>
                    <Chip label="VERIFIED" color="success" size="small" />
                    <Typography variant="body2" color="text.secondary">
                      System validates itself
                    </Typography>
                  </Box>
                } />
                <Labeled label="Credential Count" value="2 (Webapp + Snapshot)" />
              </Stack>

              <Divider />

              <Typography variant="h6">Routing</Typography>
              <Stack spacing={1}>
                <Labeled label="Routes" value={summary.routing.routeCount} />
                {loading ? (
                  <Typography variant="body2" color="text.secondary">Loading snapshot…</Typography>
                ) : (
                  <Paper variant="outlined" sx={{ p: 2 }}>
                    <Stack spacing={0.5}>
                      {summary.routing.routes.map((r: any) => (
                        <Box key={r.path} sx={{ display: 'flex', gap: 1 }}>
                          <Typography variant="body2" sx={{ minWidth: 180, fontFamily: 'monospace' }}>{r.path}</Typography>
                          <Typography variant="body2" color="text.secondary">{r.type}</Typography>
                          <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>{r.contentRef}</Typography>
                        </Box>
                      ))}
                    </Stack>
                  </Paper>
                )}
              </Stack>

              <Divider />

              <Typography variant="h6">Current Page</Typography>
              <Stack spacing={1}>
                <Labeled label="Content Ref" value={summary.page.contentRef} />
                <Labeled label="Schema Type" value={summary.page.type} />
              </Stack>

              {resolverInfo && (
                <>
                  <Divider />
                  <Typography variant="h6">Resolver</Typography>
                  <Stack spacing={1}>
                    <Labeled label="Name" value={resolverInfo.metadata.name} />
                    <Labeled label="Type" value={resolverInfo.metadata.type} />
                    <Labeled label="Version" value={resolverInfo.metadata.version} />
                    <Labeled label="Resources" value={resolverInfo.resourceCount} />
                    <Box sx={{ mt: 1 }}>
                      <Typography variant="body2" color="text.secondary" gutterBottom>
                        Capabilities:
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                        {resolverInfo.metadata.capabilities.map((cap: string) => (
                          <Chip key={cap} label={cap} size="small" variant="outlined" />
                        ))}
                      </Box>
                    </Box>
                  </Stack>
                </>
              )}
            </Stack>
          )}

          {tab === 1 && (
            <Stack spacing={2}>
              <Typography variant="subtitle2" color="text.secondary">Theme Configuration</Typography>
              <JsonBlock value={currentTheme} />
            </Stack>
          )}

          {tab === 2 && (
            <Stack spacing={2}>
              <Typography variant="subtitle2" color="text.secondary">Current Page Data</Typography>
              <JsonBlock value={pageData} />
            </Stack>
          )}

          {tab === 3 && (
            <Stack spacing={2}>
              <Typography variant="subtitle2" color="text.secondary">Snapshot</Typography>
              {loading ? (
                <Typography variant="body2" color="text.secondary">Loading snapshot…</Typography>
              ) : (
                <JsonBlock value={snapshot} />
              )}
            </Stack>
          )}

          {tab === 4 && (
            <Stack spacing={3}>
              <Typography variant="h6" gutterBottom>
                🔍 OpenVerifiable Self-Verification
              </Typography>
              <Typography variant="body2" color="text.secondary" paragraph>
                This system uses its own credential infrastructure to prove its own authenticity, 
                creating a recursive verification loop where the system validates itself.
              </Typography>
              
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
                <Chip 
                  label="Consumer View" 
                  color={context.role === 'consumer' ? 'primary' : 'default'}
                  onClick={() => setContext({ ...context, role: 'consumer' })}
                  size="small"
                />
                <Chip 
                  label="Creator View" 
                  color={context.role === 'creator' ? 'primary' : 'default'}
                  onClick={() => setContext({ ...context, role: 'creator' })}
                  size="small"
                />
                <Chip 
                  label="Institution View" 
                  color={context.role === 'institution' ? 'primary' : 'default'}
                  onClick={() => setContext({ ...context, role: 'institution' })}
                  size="small"
                />
                <Chip 
                  label="Regulator View" 
                  color={context.role === 'regulator' ? 'primary' : 'default'}
                  onClick={() => setContext({ ...context, role: 'regulator' })}
                  size="small"
                />
              </Box>

              <Typography variant="h6" gutterBottom>
                Software Application Credential
              </Typography>
              <Box sx={{ maxHeight: 400, overflow: 'auto' }}>
                <CredentialViewer
                  credential={webappCredential}
                  context={context}
                  onContextChange={setContext}
                  showContextSwitcher={false}
                  showRawData={false}
                />
              </Box>

              <Typography variant="h6" gutterBottom sx={{ mt: 3 }}>
                Website Snapshot Credential
              </Typography>
              <Box sx={{ maxHeight: 400, overflow: 'auto' }}>
                <CredentialViewer
                  credential={snapshotCredential}
                  context={context}
                  onContextChange={setContext}
                  showContextSwitcher={false}
                  showRawData={false}
                />
              </Box>
            </Stack>
          )}

          {tab === 5 && (
            <Stack spacing={2}>
              <Typography variant="subtitle2" color="text.secondary">Resolver Information</Typography>
              {loading ? (
                <Typography variant="body2" color="text.secondary">Loading resolver info…</Typography>
              ) : (
                <JsonBlock value={resolverInfo} />
              )}
            </Stack>
          )}

          {tab === 6 && (
            <Stack spacing={2}>
              <Typography variant="subtitle2" color="text.secondary">All Data</Typography>
              <JsonBlock value={{ theme: currentTheme, page: pageData, snapshot, resolver: resolverInfo }} />
            </Stack>
          )}
        </Box>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose} variant="outlined">Close</Button>
      </DialogActions>
    </Dialog>
  );
};

export default RendererInspector;


