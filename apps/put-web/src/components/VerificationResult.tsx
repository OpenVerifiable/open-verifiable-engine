import { Box, Typography, Paper, Grid, Chip, Alert, Stack, Card, CardContent } from '@mui/material';
import { CheckCircle, Cancel, Warning } from '@mui/icons-material';
import { RiskFlag, RiskBadge } from './RiskBadge.js';
import { DuplicateMatchesSection } from './duplicates/DuplicateMatchesSection.js';

interface VerificationResultProps {
  hash?: string;
  flags?: RiskFlag[];
  metadata?: Record<string, unknown>;
  c2paPresent?: boolean;
  c2paHash?: string;
  c2paHashMatch?: boolean;
  previewUrl?: string;
}

// Helper function to extract active manifest from metadata
const extractActiveManifest = (metadata?: Record<string, unknown>): Record<string, unknown> | null => {
  if (!metadata) return null;

  // Check if metadata is a manifest store structure (like the JSON files)
  const manifestStore = metadata as Record<string, unknown>;
  
  // Handle manifest store structure: { active_manifest: "...", manifests: { ... } }
  if (manifestStore.manifests && typeof manifestStore.manifests === 'object') {
    const activeManifestLabel = manifestStore.active_manifest || manifestStore.activeManifest;
    if (activeManifestLabel && manifestStore.manifests[activeManifestLabel]) {
      return manifestStore.manifests[activeManifestLabel];
    }
  }

  // Handle direct manifest structure
  if (metadata.manifest && typeof metadata.manifest === 'object') {
    return metadata.manifest;
  }

  // If metadata itself is a manifest
  if (metadata.assertions || metadata.ingredients) {
    return metadata;
  }

  return null;
};

// Helper function to extract ingredients from metadata
const extractIngredients = (metadata?: Record<string, unknown>): Array<Record<string, unknown>> => {
  const manifest = extractActiveManifest(metadata);
  if (!manifest) return [];

  if (Array.isArray(manifest.ingredients)) {
    return manifest.ingredients;
  }

  return [];
};

// Helper function to extract actions from metadata
const extractActions = (metadata?: Record<string, unknown>): Array<Record<string, unknown>> => {
  const manifest = extractActiveManifest(metadata);
  if (!manifest) return [];

  // Actions are in assertions with label "c2pa.actions" or "c2pa.actions.v2"
  const assertions = manifest.assertions || [];
  const actionsAssertion = assertions.find((a: Record<string, unknown>) => 
    a.label === 'c2pa.actions' || a.label === 'c2pa.actions.v2'
  );

  if (actionsAssertion?.data?.actions && Array.isArray(actionsAssertion.data.actions)) {
    return actionsAssertion.data.actions;
  }

  return [];
};

// Helper function to format action name for display
const formatActionName = (action: string): string => {
  // Remove "c2pa." prefix and format
  const name = action.replace(/^c2pa\./, '');
  // Convert camelCase to Title Case
  return name
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, str => str.toUpperCase())
    .trim();
};

// Interface for a manifest in the chain
interface ManifestChainItem {
  label: string;
  title: string;
  format?: string;
  thumbnail?: string;
  validationStatus?: string;
  actions: Array<Record<string, unknown>>;
  ingredients: Array<Record<string, unknown>>;
  isActive: boolean;
  signatureInfo?: Record<string, unknown>;
}

// Helper function to extract full manifest chain recursively
const extractManifestChain = (metadata?: Record<string, unknown>): ManifestChainItem[] => {
  if (!metadata) return [];

  const manifestStore = metadata as Record<string, unknown>;
  const chain: ManifestChainItem[] = [];
  const visited = new Set<string>();

  // Get manifest store structure
  if (!manifestStore.manifests || typeof manifestStore.manifests !== 'object') {
    return [];
  }

  const manifests = manifestStore.manifests;
  const activeManifestLabel = manifestStore.active_manifest || manifestStore.activeManifest;

  // Recursive function to process a manifest and its ingredients
  const processManifest = (manifestLabel: string, isActive: boolean = false): void => {
    if (visited.has(manifestLabel)) return; // Avoid cycles
    visited.add(manifestLabel);

    const manifest = manifests[manifestLabel];
    if (!manifest) return;

    // Extract actions from this manifest
    const assertions = manifest.assertions || [];
    const actionsAssertion = assertions.find((a: Record<string, unknown>) => 
      a.label === 'c2pa.actions' || a.label === 'c2pa.actions.v2'
    );
    const actions = actionsAssertion?.data?.actions || [];

    // Extract ingredients
    const ingredients = Array.isArray(manifest.ingredients) ? manifest.ingredients : [];

    // Extract validation status
    let validationStatus: string | undefined;
    if (manifestStore.validation_results) {
      const validation = manifestStore.validation_results[manifestLabel] || 
                        manifestStore.validation_results.activeManifest;
      if (validation) {
        validationStatus = validation.status || validation.code || 'unknown';
      }
    }

    // Extract thumbnail - check for thumbnail in resources or ingredient thumbnail
    let thumbnail: string | undefined;
    
    // First, check if this manifest has a thumbnail in its resources
    if (manifest.resources) {
      const resources = manifest.resources.resources || manifest.resources;
      if (typeof resources === 'object') {
        for (const [uri, resource] of Object.entries(resources)) {
          if (uri.includes('thumbnail') || uri.includes('thumb')) {
            // If it's a data URI or blob URL, use it directly
            if (typeof resource === 'string' && (resource.startsWith('data:') || resource.startsWith('blob:'))) {
              thumbnail = resource;
              break;
            }
          }
        }
      }
    }
    
    // If no thumbnail found, check if any ingredient has a thumbnail we can use
    if (!thumbnail && ingredients.length > 0) {
      for (const ingredient of ingredients) {
        if (ingredient.thumbnail) {
          // Check if thumbnail is a resource reference or direct data
          const thumb = ingredient.thumbnail;
          if (typeof thumb === 'string' && (thumb.startsWith('data:') || thumb.startsWith('blob:'))) {
            thumbnail = thumb;
            break;
          }
          // If thumbnail has an identifier, we might be able to resolve it from resources
          if (thumb?.identifier && manifest.resources) {
            const resources = manifest.resources.resources || manifest.resources;
            if (typeof resources === 'object' && resources[thumb.identifier]) {
              const thumbResource = resources[thumb.identifier];
              if (typeof thumbResource === 'string' && (thumbResource.startsWith('data:') || thumbResource.startsWith('blob:'))) {
                thumbnail = thumbResource;
                break;
              }
            }
          }
        }
      }
    }

    // Add this manifest to the chain
    chain.push({
      label: manifestLabel,
      title: manifest.title || manifestLabel,
      format: manifest.format,
      thumbnail,
      validationStatus,
      actions,
      ingredients,
      isActive,
      signatureInfo: manifest.signature_info,
    });

    // Process ingredient manifests recursively
    for (const ingredient of ingredients) {
      const ingredientManifestLabel = ingredient.active_manifest || ingredient.activeManifest;
      if (ingredientManifestLabel && manifests[ingredientManifestLabel]) {
        processManifest(ingredientManifestLabel, false);
      }
    }
  };

  // Start with the active manifest
  if (activeManifestLabel) {
    processManifest(activeManifestLabel, true);
  }

  return chain;
};

export const VerificationResult = ({ hash, flags, metadata, c2paPresent, c2paHash, c2paHashMatch, previewUrl }: VerificationResultProps) => {
  const ingredients = extractIngredients(metadata);
  const actions = extractActions(metadata);
  const manifestChain = extractManifestChain(metadata);
  
  return (
    <Paper elevation={2} sx={{ p: 3, mt: 4 }}>
      <Typography variant="h5" sx={{ mb: 3 }}>
        Analysis Result
      </Typography>
      
      {previewUrl && (
        <Box sx={{ mb: 3, textAlign: 'center' }}>
          <Box
            component="img"
            src={previewUrl}
            alt="Uploaded Asset"
            sx={{
              maxWidth: '100%',
              maxHeight: '300px',
              borderRadius: 1,
              boxShadow: 2,
            }}
          />
        </Box>
      )}
      
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6}>
          <Typography variant="subtitle2" fontWeight={600} gutterBottom>
            Asset Hash (SHA-256)
          </Typography>
          <Typography
            variant="body2"
            component="code"
            sx={{
              fontFamily: 'monospace',
              wordBreak: 'break-all',
              display: 'block',
              backgroundColor: 'action.hover',
              p: 1,
              borderRadius: 1,
            }}
          >
            {hash}
          </Typography>
        </Grid>
        <Grid item xs={12} sm={6}>
          <Typography variant="subtitle2" fontWeight={600} gutterBottom>
            C2PA Manifest
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {c2paPresent ? (
              <Chip icon={<CheckCircle />} label="Detected" color="success" size="small" />
            ) : (
              <Chip icon={<Cancel />} label="Not Found" color="error" size="small" />
            )}
          </Box>
          {c2paPresent && c2paHash && (
            <Box sx={{ mt: 1 }}>
              <Typography variant="caption" color="text.secondary">
                Hash: {c2paHash.substring(0, 16)}...
              </Typography>
              {c2paHashMatch !== undefined && (
                <Chip
                  icon={c2paHashMatch ? <CheckCircle /> : <Cancel />}
                  label={c2paHashMatch ? 'Verified' : 'Mismatch'}
                  color={c2paHashMatch ? 'success' : 'error'}
                  size="small"
                  sx={{ ml: 1 }}
                />
              )}
            </Box>
          )}
        </Grid>
      </Grid>

      {flags && flags.length > 0 && (
        <Box sx={{ mb: 3 }}>
          <Typography variant="subtitle2" fontWeight={600} gutterBottom>
            Risk Signals
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
            {flags.map((flag, i) => (
              <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                <RiskBadge flag={flag} />
                {flag.details && (
                  <Typography variant="body2" color="text.secondary">
                    {flag.details}
                  </Typography>
                )}
              </Box>
            ))}
          </Box>
        </Box>
      )}

      {c2paPresent && actions.length > 0 && (
        <Box sx={{ mb: 3 }}>
          <Typography variant="subtitle2" fontWeight={600} gutterBottom>
            Manifest Actions
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Actions performed on this asset:
          </Typography>
          <Stack spacing={1}>
            {actions.map((action: Record<string, unknown>, index: number) => (
              <Card
                key={`action-${index}`}
                variant="outlined"
                sx={{ bgcolor: 'background.paper' }}
              >
                <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                    <Chip 
                      label={formatActionName(action.action || 'unknown')} 
                      size="small" 
                      color="primary"
                      sx={{ fontWeight: 600 }}
                    />
                    {action.softwareAgent?.name && (
                      <Typography variant="caption" color="text.secondary">
                        via {action.softwareAgent.name}
                      </Typography>
                    )}
                  </Box>
                  {action.digitalSourceType && (
                    <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
                      Source: {action.digitalSourceType.includes('trainedAlgorithmicMedia') 
                        ? 'AI Generated' 
                        : action.digitalSourceType.includes('composite') 
                        ? 'Composite'
                        : action.digitalSourceType}
                    </Typography>
                  )}
                  {action.parameters?.ingredients && Array.isArray(action.parameters.ingredients) && action.parameters.ingredients.length > 0 && (
                    <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
                      Used {action.parameters.ingredients.length} ingredient{action.parameters.ingredients.length > 1 ? 's' : ''}
                    </Typography>
                  )}
                </CardContent>
              </Card>
            ))}
          </Stack>
        </Box>
      )}

      {/* Manifest Chain - Similar to Adobe's verify tool */}
      {c2paPresent && manifestChain.length > 0 && (
        <Box sx={{ mb: 3 }}>
          <Typography variant="subtitle2" fontWeight={600} gutterBottom>
            Manifest Chain
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Complete chain of manifests showing the provenance history:
          </Typography>
          <Stack spacing={2}>
            {manifestChain.map((manifestItem, index) => (
              <Card
                key={`manifest-${manifestItem.label}-${index}`}
                variant="outlined"
                sx={{
                  border: manifestItem.isActive ? '2px solid' : '1px solid',
                  borderColor: manifestItem.isActive ? 'primary.main' : 'divider',
                  bgcolor: manifestItem.isActive ? 'action.hover' : 'background.paper',
                }}
              >
                <CardContent sx={{ p: 2 }}>
                  <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
                    {/* Thumbnail/Preview */}
                    <Box
                      sx={{
                        width: 120,
                        height: 120,
                        flexShrink: 0,
                        borderRadius: 1,
                        overflow: 'hidden',
                        bgcolor: 'action.hover',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        border: '1px solid',
                        borderColor: 'divider',
                      }}
                    >
                      {manifestItem.thumbnail ? (
                        <Box
                          component="img"
                          src={manifestItem.thumbnail}
                          alt={manifestItem.title}
                          sx={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                          }}
                        />
                      ) : previewUrl && index === 0 ? (
                        <Box
                          component="img"
                          src={previewUrl}
                          alt={manifestItem.title}
                          sx={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                          }}
                        />
                      ) : (
                        <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center', p: 1 }}>
                          No preview
                        </Typography>
                      )}
                    </Box>

                    {/* Manifest Details */}
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                        <Typography variant="subtitle1" fontWeight={600} noWrap>
                          {manifestItem.title}
                        </Typography>
                        {manifestItem.isActive && (
                          <Chip
                            label="Active"
                            size="small"
                            color="primary"
                            sx={{ height: 20, fontSize: '0.7rem' }}
                          />
                        )}
                        {manifestItem.validationStatus && (
                          <Chip
                            icon={
                              manifestItem.validationStatus === 'valid' || manifestItem.validationStatus === 'Valid' ? (
                                <CheckCircle />
                              ) : manifestItem.validationStatus === 'unrecognized' || manifestItem.validationStatus === 'Unrecognized' ? (
                                <Warning />
                              ) : (
                                <Cancel />
                              )
                            }
                            label={
                              manifestItem.validationStatus === 'valid' || manifestItem.validationStatus === 'Valid'
                                ? 'Valid'
                                : manifestItem.validationStatus === 'unrecognized' || manifestItem.validationStatus === 'Unrecognized'
                                ? 'Unrecognized'
                                : manifestItem.validationStatus
                            }
                            size="small"
                            color={
                              manifestItem.validationStatus === 'valid' || manifestItem.validationStatus === 'Valid'
                                ? 'success'
                                : manifestItem.validationStatus === 'unrecognized' || manifestItem.validationStatus === 'Unrecognized'
                                ? 'warning'
                                : 'error'
                            }
                            sx={{ height: 20, fontSize: '0.7rem' }}
                          />
                        )}
                      </Box>

                      {manifestItem.format && (
                        <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                          Format: {manifestItem.format}
                        </Typography>
                      )}

                      {/* Actions */}
                      {manifestItem.actions.length > 0 && (
                        <Box sx={{ mb: 1 }}>
                          <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.5 }}>
                            Actions:
                          </Typography>
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                            {manifestItem.actions.map((action: Record<string, unknown>, actionIndex: number) => (
                              <Chip
                                key={`action-${index}-${actionIndex}`}
                                label={formatActionName(action.action || 'unknown')}
                                size="small"
                                variant="outlined"
                                sx={{ height: 20, fontSize: '0.65rem' }}
                              />
                            ))}
                          </Box>
                        </Box>
                      )}

                      {/* Signature Info */}
                      {manifestItem.signatureInfo && (
                        <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
                          Signed: {manifestItem.signatureInfo.time 
                            ? new Date(manifestItem.signatureInfo.time).toLocaleString()
                            : 'Unknown date'}
                        </Typography>
                      )}

                      {/* Ingredient count */}
                      {manifestItem.ingredients.length > 0 && (
                        <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
                          Uses {manifestItem.ingredients.length} ingredient{manifestItem.ingredients.length > 1 ? 's' : ''}
                        </Typography>
                      )}
                    </Box>
                  </Box>
                </CardContent>
              </Card>
            ))}
          </Stack>
        </Box>
      )}

      {c2paPresent && ingredients.length > 0 && (
        <Box sx={{ mb: 3 }}>
          <Typography variant="subtitle2" fontWeight={600} gutterBottom>
            Manifest Ingredients
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            This asset was created using the following source files:
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap">
            {ingredients.map((ingredient: Record<string, unknown>, index: number) => (
              <Card
                key={`${ingredient?.title ?? ingredient?.instance_id ?? 'ingredient'}-${index}`}
                variant="outlined"
                sx={{ minWidth: '140px', maxWidth: '200px' }}
              >
                <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                  <Typography variant="caption" fontWeight={600} display="block" noWrap title={ingredient?.title || 'Unknown file'}>
                    {ingredient?.title || ingredient?.instance_id || 'Unknown file'}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
                    {ingredient?.format || 'Unknown format'}
                  </Typography>
                  {ingredient?.relationship && (
                    <Chip 
                      label={ingredient.relationship} 
                      size="small" 
                      variant="outlined"
                      sx={{ mt: 0.5, height: 18, fontSize: '0.65rem' }} 
                    />
                  )}
                  {ingredient?.active_manifest && (
                    <Chip 
                      label="Has credentials" 
                      size="small" 
                      color="success" 
                      sx={{ mt: 0.5, height: 18, fontSize: '0.65rem' }} 
                    />
                  )}
                  {ingredient?.validation_results && (
                    <Box sx={{ mt: 0.5 }}>
                      <Chip 
                        icon={<CheckCircle />}
                        label="Validated" 
                        size="small" 
                        color="success" 
                        sx={{ height: 18, fontSize: '0.65rem' }} 
                      />
                    </Box>
                  )}
                </CardContent>
              </Card>
            ))}
          </Stack>
        </Box>
      )}

      {metadata && (
        <Box>
          <Typography variant="subtitle2" fontWeight={600} gutterBottom>
            Public Metadata
          </Typography>
          <Paper
            variant="outlined"
            sx={{
              p: 2,
              backgroundColor: 'action.hover',
              overflow: 'auto',
              maxHeight: '400px',
            }}
          >
            <Typography
              component="pre"
              variant="caption"
              sx={{
                fontFamily: 'monospace',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                m: 0,
              }}
            >
              {JSON.stringify(metadata, null, 2)}
            </Typography>
          </Paper>
        </Box>
      )}

      {/* Duplicate Detection Section */}
      {hash && (
        <DuplicateMatchesSection
          hash={hash}
          metadata={metadata}
        />
      )}
    </Paper>
  );
};



