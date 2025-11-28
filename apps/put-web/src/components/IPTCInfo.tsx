import { useEffect, useState } from 'react';
import { Box, Typography, Link, Paper, CircularProgress } from '@mui/material';
import { MenuBook } from '@mui/icons-material';
import { getDigitalSourceTypeInfo, type IPTCConcept } from '../lib/iptc-newscodes.js';

interface IPTCInfoProps {
  iptcUri?: string;
}

/**
 * Component to fetch and display IPTC NewsCodes definition
 * Used for C2PA digitalSourceType disclosure
 */
export const IPTCInfo = ({ iptcUri }: IPTCInfoProps) => {
  const [iptcInfo, setIptcInfo] = useState<IPTCConcept | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!iptcUri) {
      setIptcInfo(null);
      return;
    }

    setLoading(true);
    setError(null);
    
    getDigitalSourceTypeInfo(iptcUri)
      .then(info => {
        setIptcInfo(info);
        setLoading(false);
      })
      .catch(err => {
        console.warn('Failed to fetch IPTC concept:', err);
        setError('Failed to load definition');
        setLoading(false);
      });
  }, [iptcUri]);

  if (!iptcUri) return null;

  if (loading) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }}>
        <CircularProgress size={16} />
        <Typography variant="caption" color="text.secondary">
          Loading definition...
        </Typography>
      </Box>
    );
  }

  if (error || !iptcInfo) {
    return (
      <Box sx={{ mt: 1 }}>
        <Link
          href={iptcUri}
          target="_blank"
          rel="noopener noreferrer"
          variant="caption"
          color="primary"
        >
          <MenuBook sx={{ fontSize: 16, verticalAlign: 'middle', mr: 0.5 }} />
          View IPTC definition
        </Link>
      </Box>
    );
  }

  return (
    <Paper
      variant="outlined"
      sx={{
        mt: 1,
        p: 1.5,
        backgroundColor: 'action.hover',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
        <MenuBook sx={{ fontSize: 18 }} />
        <Typography variant="subtitle2" fontWeight={600}>
          {iptcInfo.name || 'IPTC Definition'}
        </Typography>
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.5, display: 'block' }}>
        {iptcInfo.definition}
      </Typography>
      <Link
        href={iptcUri}
        target="_blank"
        rel="noopener noreferrer"
        variant="caption"
        color="primary"
        sx={{ mt: 0.5, display: 'block' }}
      >
        Source: IPTC NewsCodes
      </Link>
    </Paper>
  );
};


