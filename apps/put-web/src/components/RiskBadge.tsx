import { Chip, Box } from '@mui/material';
import { Link as LinkIcon } from '@mui/icons-material';
import { getFlagDefinition, getFlagDisplayName, localizeFlag } from '../lib/flag-registry.js';

export interface RiskFlag {
  severity: string;
  flagId: string;
  details?: string;
  category?: string;
  scope?: string;
}

const getSeverityColor = (severity: string): 'error' | 'warning' | 'info' | 'success' | 'default' => {
  switch (severity) {
    case 'critical':
    case 'high':
      return 'error';
    case 'warning':
    case 'medium':
      return 'warning';
    case 'info':
    case 'low':
      return 'info';
    case 'pass':
      return 'success';
    default:
      return 'default';
  }
};

export const RiskBadge = ({ flag }: { flag: RiskFlag }) => {
  // Handle both 'code' and 'flagId' fields for backward compatibility
  const flagObj = flag as Record<string, unknown> & { code?: string; flagId?: string };
  const flagId = flagObj.code || flagObj.flagId;
  const flagDef = flagId ? getFlagDefinition(flagId, {
    severity: flag.severity,
    category: flag.category,
    details: flag.details,
    registryReference: flagObj.registryReference as string | undefined
  }) : null;
  const displayName = flagDef 
    ? localizeFlag(flagDef, 'en').name 
    : getFlagDisplayName(flagId);
  const icon = flagDef?.icon || '⚠️';
  const isExternal = flagDef?.namespace && flagDef.namespace !== 'ove';

  return (
    <Chip
      icon={<Box component="span" sx={{ fontSize: '0.9rem' }}>{icon}</Box>}
      label={
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <span>{displayName}</span>
          {isExternal && (
            <LinkIcon sx={{ fontSize: 14, opacity: 0.7 }} titleAccess={`External flag from ${flagDef?.namespace} namespace`} />
          )}
        </Box>
      }
      color={getSeverityColor(flag.severity)}
      variant="outlined"
      size="small"
      sx={{ mr: 1, mb: 0.5 }}
    />
  );
};



