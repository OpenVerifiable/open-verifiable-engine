import { useEffect, useState } from 'react';
import { Box, Typography, Link, Paper, CircularProgress } from '@mui/material';
import { MenuBook } from '@mui/icons-material';

interface IPTCConcept {
  qcode: string;
  uri: string;
  name: string;
  definition: string;
  scheme: string;
}

interface IPTCInfoProps {
  iptcUri?: string;
}

async function fetchIPTCConcept(uri: string): Promise<IPTCConcept | null> {
  try {
    const jsonLdUrl = `${uri}.jsonld`;
    const response = await fetch(jsonLdUrl, {
      headers: {
        'Accept': 'application/ld+json, application/json'
      }
    });

    if (!response.ok) {
      return await fetchIPTCConceptFromHTML(uri);
    }

    const data = await response.json();
    
    if (Array.isArray(data)) {
      const concept = data.find((item: any) => item['@type'] === 'skos:Concept');
      if (concept) {
        const prefLabel = concept['skos:prefLabel'] || concept['prefLabel'];
        const definition = concept['skos:definition'] || concept['definition'];
        const qcode = concept['@id']?.split('/').pop() || '';
        
        return {
          qcode,
          uri: concept['@id'] || uri,
          name: typeof prefLabel === 'string' ? prefLabel : prefLabel?.['@value'] || prefLabel?.['en-GB'] || '',
          definition: typeof definition === 'string' ? definition : definition?.['@value'] || definition?.['en-GB'] || '',
          scheme: concept['skos:inScheme']?.['@id'] || ''
        };
      }
    }
    
    return null;
  } catch (error) {
    console.warn('Failed to fetch IPTC concept from JSON-LD, trying HTML fallback:', error);
    return await fetchIPTCConceptFromHTML(uri);
  }
}

async function fetchIPTCConceptFromHTML(uri: string): Promise<IPTCConcept | null> {
  try {
    const response = await fetch(uri);
    if (!response.ok) return null;
    
    const html = await response.text();
    
    const qcodeMatch = html.match(/Concept ID \(QCode\) = ([^,]+)/);
    const qcode = qcodeMatch ? qcodeMatch[1].trim() : '';
    
    const nameMatch = html.match(/Name\(en-GB\): ([^\n]+)/);
    const name = nameMatch ? nameMatch[1].trim() : '';
    
    const defMatch = html.match(/Definition\(en-GB\): ([^\n]+)/);
    const definition = defMatch ? defMatch[1].trim() : '';
    
    if (!name && !definition) return null;
    
    return {
      qcode,
      uri,
      name,
      definition,
      scheme: 'http://cv.iptc.org/newscodes/digitalsourcetype/'
    };
  } catch (error) {
    console.warn('Failed to fetch IPTC concept from HTML:', error);
    return null;
  }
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
    
    fetchIPTCConcept(iptcUri)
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

