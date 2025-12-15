# EPIC 2 - Phase 5: Frontend & UX

**Epic:** EPIC 2 - Patreon-Gated Vaults  
**Phase:** 5 of 6  
**Duration:** 16 days (3.2 weeks)  
**Status:** 🟡 Ready to Start (After Phases 1-4)  
**Dependencies:** Phases 1-4 complete (backend functional)

---

## 📋 Phase Overview

This phase builds the complete frontend experience for both creators and patrons. It brings the backend infrastructure to life with intuitive UX for vault management, patron unlock flows, and evidence visualization.

**What We're Building:**
- ✅ Patreon unlock UI for patrons
- ✅ Vault management dashboard for creators
- ✅ Tier-based provenance viewer
- ✅ Disclosure policy editor (visual)

---

## 🎯 Phase Goals

1. ✅ Enable patrons to unlock vaults with Patreon OAuth
2. ✅ Provide creators with comprehensive vault management tools
3. ✅ Visualize provenance evidence at appropriate detail levels
4. ✅ Make evidence disclosure policies easy to configure

---

## 🎫 Detailed Tickets

### **Ticket 2.7.1: Patreon Unlock UI Component**

**Priority:** P0  
**Estimate:** 3 days

#### Component Structure

```typescript
// apps/put-web/src/components/vault/PatreonUnlock.tsx

import React, { useState } from 'react';
import { Button, CircularProgress, Alert, Box, Typography } from '@mui/material';
import { LockOpen as UnlockIcon } from '@mui/icons-material';

interface PatreonUnlockProps {
  vaultId: string;
  creatorName: string;
  onUnlockSuccess: () => void;
}

export const PatreonUnlock: React.FC<PatreonUnlockProps> = ({
  vaultId,
  creatorName,
  onUnlockSuccess,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUnlock = async () => {
    setLoading(true);
    setError(null);

    try {
      // Step 1: Initiate Patreon OAuth
      const authUrl = await initiatePatreonAuth(vaultId);
      
      // Step 2: Redirect to Patreon
      window.location.href = authUrl;
      
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unlock vault');
      setLoading(false);
    }
  };

  return (
    <Box sx={{ textAlign: 'center', py: 4 }}>
      <UnlockIcon sx={{ fontSize: 64, color: 'primary.main', mb: 2 }} />
      
      <Typography variant="h5" gutterBottom>
        Unlock {creatorName}'s Vault
      </Typography>
      
      <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
        Connect your Patreon account to access supporter-exclusive content and provenance insights.
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <Button
        variant="contained"
        size="large"
        onClick={handleUnlock}
        disabled={loading}
        startIcon={loading ? <CircularProgress size={20} /> : <UnlockIcon />}
        sx={{ px: 4 }}
      >
        {loading ? 'Connecting...' : 'Unlock with Patreon'}
      </Button>

      <Typography variant="caption" display="block" sx={{ mt: 2, color: 'text.secondary' }}>
        You'll be redirected to Patreon to authorize access
      </Typography>
    </Box>
  );
};

/**
 * Initiate Patreon OAuth flow
 */
async function initiatePatreonAuth(vaultId: string): Promise<string> {
  const response = await fetch('/api/v1/patreon/auth/initiate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ vaultId }),
  });

  if (!response.ok) {
    throw new Error('Failed to initiate Patreon auth');
  }

  const data = await response.json();
  return data.authUrl;
}
```

#### OAuth Callback Handler

```typescript
// apps/put-web/src/pages/PatreonCallbackPage.tsx

import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CircularProgress, Alert, Box, Typography } from '@mui/material';

export const PatreonCallbackPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleCallback = async () => {
      const code = searchParams.get('code');
      const state = searchParams.get('state');
      const errorParam = searchParams.get('error');

      if (errorParam) {
        setError(`Patreon authorization failed: ${errorParam}`);
        return;
      }

      if (!code || !state) {
        setError('Invalid callback parameters');
        return;
      }

      try {
        // Exchange code for tokens
        const response = await fetch('/api/v1/patreon/auth/callback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, state }),
        });

        if (!response.ok) {
          throw new Error('Failed to complete Patreon authorization');
        }

        const data = await response.json();

        // Redirect to vault
        if (data.vaultId) {
          navigate(`/vaults/${data.vaultId}`);
        } else {
          navigate('/dashboard');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error');
      }
    };

    handleCallback();
  }, [searchParams, navigate]);

  if (error) {
    return (
      <Box sx={{ textAlign: 'center', py: 8 }}>
        <Alert severity="error">{error}</Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ textAlign: 'center', py: 8 }}>
      <CircularProgress size={60} />
      <Typography variant="h6" sx={{ mt: 3 }}>
        Completing authorization...
      </Typography>
    </Box>
  );
};
```

#### Acceptance Criteria

- ✅ OAuth flow works end-to-end
- ✅ Loading states during redirect
- ✅ Error handling comprehensive
- ✅ Mobile-friendly design
- ✅ Accessible (WCAG 2.1 AA)
- ✅ Success redirects to vault

---

### **Ticket 2.8.1: Vault Dashboard Page**

**Priority:** P0  
**Estimate:** 5 days

#### Page Structure

```typescript
// apps/put-web/src/pages/PatreonVaultPage.tsx

import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { 
  Box, Typography, Grid, Card, CardContent, Tab, Tabs,
  Button, Chip, Alert 
} from '@mui/material';
import { PatreonIcon } from '../components/icons/PatreonIcon';

interface VaultData {
  vaultId: string;
  vaultDid: string;
  displayName: string;
  description: string;
  campaignId: string;
  assets: VaultAsset[];
  patronStats: PatronStats;
}

interface PatronStats {
  totalPatrons: number;
  patronsByTier: Array<{ tierId: string; tierTitle: string; count: number }>;
}

export const PatreonVaultPage: React.FC = () => {
  const { vaultId } = useParams<{ vaultId: string }>();
  const [vault, setVault] = useState<VaultData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(0);

  useEffect(() => {
    loadVaultData();
  }, [vaultId]);

  const loadVaultData = async () => {
    try {
      const response = await fetch(`/api/v1/vaults/${vaultId}`);
      const data = await response.json();
      setVault(data);
    } catch (error) {
      console.error('Failed to load vault:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <CircularProgress />;
  if (!vault) return <Alert severity="error">Vault not found</Alert>;

  return (
    <Box sx={{ p: 3 }}>
      {/* Header */}
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" gutterBottom>
          {vault.displayName}
        </Typography>
        <Typography variant="body1" color="text.secondary">
          {vault.description}
        </Typography>
        <Chip
          icon={<PatreonIcon />}
          label="Patreon-Gated Vault"
          color="primary"
          sx={{ mt: 2 }}
        />
      </Box>

      {/* Stats */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Typography variant="h6">{vault.assets.length}</Typography>
              <Typography variant="body2" color="text.secondary">
                Total Assets
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Typography variant="h6">{vault.patronStats.totalPatrons}</Typography>
              <Typography variant="body2" color="text.secondary">
                Total Patrons
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Typography variant="h6">
                {vault.patronStats.patronsByTier.length}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Active Tiers
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Tabs */}
      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        <Tabs value={activeTab} onChange={(e, v) => setActiveTab(v)}>
          <Tab label="Assets" />
          <Tab label="Patron Stats" />
          <Tab label="Disclosure Policy" />
          <Tab label="Earnings" />
        </Tabs>
      </Box>

      {/* Tab Panels */}
      {activeTab === 0 && <AssetsPanel vault={vault} onRefresh={loadVaultData} />}
      {activeTab === 1 && <PatronStatsPanel stats={vault.patronStats} />}
      {activeTab === 2 && <DisclosurePolicyPanel vaultId={vault.vaultId} />}
      {activeTab === 3 && <EarningsPanel vaultId={vault.vaultId} />}
    </Box>
  );
};

/**
 * Assets management panel
 */
const AssetsPanel: React.FC<{ vault: VaultData; onRefresh: () => void }> = ({
  vault,
  onRefresh,
}) => {
  const [selectedAssets, setSelectedAssets] = useState<string[]>([]);

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 3 }}>
        <Typography variant="h6">Vault Assets</Typography>
        <Button variant="contained" onClick={() => {/* Open add asset dialog */}}>
          Add Assets
        </Button>
      </Box>

      <Grid container spacing={2}>
        {vault.assets.map(asset => (
          <Grid item xs={12} md={6} lg={4} key={asset.assetHash}>
            <AssetCard asset={asset} vaultId={vault.vaultId} />
          </Grid>
        ))}
      </Grid>
    </Box>
  );
};
```

#### Acceptance Criteria

- ✅ Full vault management UI
- ✅ Patron stats displayed
- ✅ Asset management working
- ✅ Policy editing functional
- ✅ Earnings display (if available)
- ✅ Mobile-responsive
- ✅ Accessible (WCAG 2.1 AA)

---

### **Ticket 2.9.1: Provenance Viewer Component**

**Priority:** P1  
**Estimate:** 4 days

#### Component Implementation

```typescript
// apps/put-web/src/components/vault/ProvenanceViewer.tsx

import React from 'react';
import { Box, Typography, Accordion, AccordionSummary, AccordionDetails, Chip } from '@mui/material';
import { ExpandMore as ExpandIcon } from '@mui/icons-material';
import type { EvidenceBundle } from '../../types';

interface ProvenanceViewerProps {
  bundle: EvidenceBundle;
  bundleType: string;
  assetHash: string;
}

export const ProvenanceViewer: React.FC<ProvenanceViewerProps> = ({
  bundle,
  bundleType,
  assetHash,
}) => {
  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h6">Provenance Evidence</Typography>
        <Chip 
          label={`Access Level: ${formatBundleType(bundleType)}`}
          color="primary"
          size="small"
          sx={{ mt: 1 }}
        />
      </Box>

      {/* Basic Information */}
      <Accordion defaultExpanded>
        <AccordionSummary expandIcon={<ExpandIcon />}>
          <Typography>Basic Information</Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Typography variant="body2" component="div">
            <strong>Asset Hash:</strong> {bundle.data.assetHash}
          </Typography>
          <Typography variant="body2" component="div">
            <strong>Timestamp:</strong> {new Date(bundle.data.timestamp as string).toLocaleString()}
          </Typography>
          <Typography variant="body2" component="div">
            <strong>Proof of Upload:</strong> {bundle.data.pouVcId}
          </Typography>
        </AccordionDetails>
      </Accordion>

      {/* Trust Score (supporter-lite+) */}
      {bundleType !== 'public' && (
        <Accordion defaultExpanded>
          <AccordionSummary expandIcon={<ExpandIcon />}>
            <Typography>Trust Assessment</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <TrustScoreDisplay score={bundle.data.trustScore as number} />
            {bundle.data.flagsSummary && (
              <FlagsSummary summary={bundle.data.flagsSummary as any[]} />
            )}
          </AccordionDetails>
        </Accordion>
      )}

      {/* Duplicate Detection (supporter-pro+) */}
      {(bundleType === 'supporter-pro' || bundleType === 'supporter-master' || bundleType === 'forensic') && (
        <Accordion>
          <AccordionSummary expandIcon={<ExpandIcon />}>
            <Typography>Duplicate Detection</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <DuplicateMatchesDisplay matches={bundle.data.duplicateMatches as any[]} />
          </AccordionDetails>
        </Accordion>
      )}

      {/* C2PA Analysis (supporter-master+) */}
      {(bundleType === 'supporter-master' || bundleType === 'forensic') && bundle.data.c2paSummary && (
        <Accordion>
          <AccordionSummary expandIcon={<ExpandIcon />}>
            <Typography>C2PA Provenance</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <C2PADisplay summary={bundle.data.c2paSummary as any} />
          </AccordionDetails>
        </Accordion>
      )}

      {/* Forensic Data (forensic only) */}
      {bundleType === 'forensic' && (
        <Accordion>
          <AccordionSummary expandIcon={<ExpandIcon />}>
            <Typography>Forensic Evidence (Full Access)</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <ForensicDataDisplay data={bundle.data} />
          </AccordionDetails>
        </Accordion>
      )}

      {/* Upgrade CTA */}
      {bundleType !== 'forensic' && (
        <Box sx={{ mt: 3, p: 2, bgcolor: 'background.paper', borderRadius: 1 }}>
          <Typography variant="body2" gutterBottom>
            <strong>Want deeper insights?</strong>
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 2 }}>
            {getUpgradeMessage(bundleType)}
          </Typography>
          <Button variant="outlined" size="small">
            {bundleType === 'supporter-master' ? 'Unlock Forensic Access' : 'Upgrade Your Tier'}
          </Button>
        </Box>
      )}
    </Box>
  );
};

function formatBundleType(type: string): string {
  const map: Record<string, string> = {
    'public': 'Public',
    'supporter-lite': 'Supporter Lite',
    'supporter-pro': 'Supporter Pro',
    'supporter-master': 'Supporter Master',
    'forensic': 'Forensic',
  };
  return map[type] || type;
}

function getUpgradeMessage(bundleType: string): string {
  const messages: Record<string, string> = {
    'public': 'Become a supporter to see duplicate detection and trust analysis',
    'supporter-lite': 'Upgrade to Pro tier for duplicate matches and EXIF timeline',
    'supporter-pro': 'Upgrade to Master tier for full provenance and C2PA analysis',
    'supporter-master': 'Purchase X.402 forensic access for complete evidence dossier',
  };
  return messages[bundleType] || '';
}
```

#### Acceptance Criteria

- ✅ Evidence displayed beautifully
- ✅ Different views for different tiers
- ✅ Educational explanations included
- ✅ Responsive design
- ✅ Expandable sections
- ✅ Upgrade CTAs contextual

---

### **Ticket 2.10.1: Disclosure Policy Editor UI**

**Priority:** P1  
**Estimate:** 4 days

#### Component Implementation

```typescript
// apps/put-web/src/components/vault/DisclosurePolicyEditor.tsx

import React, { useState, useEffect } from 'react';
import {
  Box, Typography, Button, Select, MenuItem, FormControl,
  InputLabel, Table, TableBody, TableCell, TableHead, TableRow,
  IconButton, Alert
} from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon, Preview as PreviewIcon } from '@mui/icons-material';

interface TierMapping {
  tierId: string;
  tierTitle: string;
  bundleType: string;
}

interface DisclosurePolicyEditorProps {
  vaultId: string;
  patreonTiers: Array<{ id: string; title: string; amountCents: number }>;
}

export const DisclosurePolicyEditor: React.FC<DisclosurePolicyEditorProps> = ({
  vaultId,
  patreonTiers,
}) => {
  const [mappings, setMappings] = useState<TierMapping[]>([]);
  const [defaultBundle, setDefaultBundle] = useState<string>('public');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadPolicy();
  }, [vaultId]);

  const loadPolicy = async () => {
    const response = await fetch(`/api/v1/vaults/${vaultId}/disclosure-policy`);
    const data = await response.json();
    if (data.policy) {
      setDefaultBundle(data.policy.defaultBundle);
      setMappings(data.mappings || []);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await fetch(`/api/v1/vaults/${vaultId}/disclosure-policy`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          defaultBundle,
          mappings,
        }),
      });
      alert('Policy saved successfully');
    } catch (error) {
      alert('Failed to save policy');
    } finally {
      setSaving(false);
    }
  };

  const addMapping = () => {
    setMappings([...mappings, {
      tierId: patreonTiers[0]?.id || '',
      tierTitle: patreonTiers[0]?.title || '',
      bundleType: 'supporter-lite',
    }]);
  };

  return (
    <Box>
      <Typography variant="h6" gutterBottom>
        Evidence Disclosure Policy
      </Typography>

      <Alert severity="info" sx={{ mb: 3 }}>
        Configure what evidence each Patreon tier can see. Higher tiers see everything lower tiers can see, plus more.
      </Alert>

      {/* Default Bundle */}
      <FormControl fullWidth sx={{ mb: 3 }}>
        <InputLabel>Default Bundle (Non-Patrons)</InputLabel>
        <Select
          value={defaultBundle}
          onChange={(e) => setDefaultBundle(e.target.value)}
        >
          <MenuItem value="public">Public (Free)</MenuItem>
          <MenuItem value="supporter-lite">Supporter Lite</MenuItem>
        </Select>
      </FormControl>

      {/* Tier Mappings */}
      <Box sx={{ mb: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
          <Typography variant="subtitle1">Tier-Specific Evidence Access</Typography>
          <Button startIcon={<AddIcon />} onClick={addMapping}>
            Add Tier
          </Button>
        </Box>

        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Patreon Tier</TableCell>
              <TableCell>Evidence Bundle</TableCell>
              <TableCell>Preview</TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {mappings.map((mapping, index) => (
              <TableRow key={index}>
                <TableCell>
                  <Select
                    value={mapping.tierId}
                    onChange={(e) => {
                      const newMappings = [...mappings];
                      const tier = patreonTiers.find(t => t.id === e.target.value);
                      newMappings[index] = {
                        ...mapping,
                        tierId: e.target.value,
                        tierTitle: tier?.title || '',
                      };
                      setMappings(newMappings);
                    }}
                    size="small"
                  >
                    {patreonTiers.map(tier => (
                      <MenuItem key={tier.id} value={tier.id}>
                        {tier.title} (${tier.amountCents / 100}/mo)
                      </MenuItem>
                    ))}
                  </Select>
                </TableCell>
                <TableCell>
                  <Select
                    value={mapping.bundleType}
                    onChange={(e) => {
                      const newMappings = [...mappings];
                      newMappings[index].bundleType = e.target.value;
                      setMappings(newMappings);
                    }}
                    size="small"
                  >
                    <MenuItem value="supporter-lite">Supporter Lite</MenuItem>
                    <MenuItem value="supporter-pro">Supporter Pro</MenuItem>
                    <MenuItem value="supporter-master">Supporter Master</MenuItem>
                  </Select>
                </TableCell>
                <TableCell>
                  <IconButton size="small" onClick={() => previewBundle(mapping.bundleType)}>
                    <PreviewIcon />
                  </IconButton>
                </TableCell>
                <TableCell>
                  <IconButton
                    size="small"
                    onClick={() => setMappings(mappings.filter((_, i) => i !== index))}
                  >
                    <DeleteIcon />
                  </IconButton>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>

      {/* Save Button */}
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
        <Button onClick={loadPolicy}>Cancel</Button>
        <Button variant="contained" onClick={handleSave} disabled={saving}>
          {saving ? 'Saving...' : 'Save Policy'}
        </Button>
      </Box>
    </Box>
  );
};

function previewBundle(bundleType: string): void {
  // Open dialog showing what this bundle includes
  alert(`Preview ${bundleType} bundle (implement dialog)`);
}
```

#### Acceptance Criteria

- ✅ Intuitive mapping UI
- ✅ Preview working
- ✅ Policies saved correctly
- ✅ Validation prevents errors
- ✅ Visual tier → bundle mapping
- ✅ Mobile-friendly

---

## 📊 Phase Success Criteria

### Completion Checklist

- [ ] All 4 tickets completed
- [ ] Evidence bundle system working
- [ ] Disclosure policies functional
- [ ] API endpoints live
- [ ] UI components tested

### Performance Targets

- ✅ Bundle generation: <1 second
- ✅ Evidence API: <500ms
- ✅ Policy save: <300ms
- ✅ UI responsive: <100ms to interact

---

## 🔗 Dependencies & Next Steps

**Depends On:**
- Phase 1-3 complete
- TrustRecord encryption from EPIC 1

**Blocks:**
- Phase 5 (Provenance Viewer needs bundles)
- Phase 6 (X.402 forensic bundle)

---

## ✅ Definition of Done

- [ ] All code merged
- [ ] Migrations applied
- [ ] 5 bundle types working
- [ ] Policies configurable
- [ ] Ready for Phase 5 frontend


