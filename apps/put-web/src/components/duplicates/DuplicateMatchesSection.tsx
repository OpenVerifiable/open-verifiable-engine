import { useState } from 'react';
import { Box, Typography, Button, CircularProgress, Alert, Stack } from '@mui/material';
import { Search } from '@mui/icons-material';
import { searchDuplicates, type ContentRegistrationMatch } from '../../api/duplicates.js';
import { MatchCard } from './MatchCard.js';

interface DuplicateMatchesSectionProps {
  hash?: string;
  perceptualHash?: string;
  metadata?: Record<string, unknown>;
}

export const DuplicateMatchesSection = ({
  hash,
  perceptualHash,
}: DuplicateMatchesSectionProps) => {
  const [matches, setMatches] = useState<ContentRegistrationMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const searchDuplicatesHandler = async () => {
    if (!hash && !perceptualHash) {
      setError('No hash or perceptual hash available for search');
      return;
    }

    setLoading(true);
    setError(null);
    setSearched(true);

    try {
      const response = await searchDuplicates({
        assetHash: hash,
        perceptualHash: perceptualHash,
        resolveDIDs: true, // Enable DID resolution to get service endpoints
      });

      setMatches(response.matches || []);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to search duplicates';
      setError(errorMessage);
      setMatches([]);
    } finally {
      setLoading(false);
    }
  };

  // Determine which match to highlight (exact match or highest similarity)
  const getHighlightedIndex = (): number | null => {
    if (matches.length === 0) return null;
    
    // First, look for exact matches
    const exactMatchIndex = matches.findIndex(m => m.evidenceType === 'hash.match');
    if (exactMatchIndex !== -1) return exactMatchIndex;
    
    // Otherwise, highlight the first one (already sorted by similarity)
    return 0;
  };

  const highlightedIndex = getHighlightedIndex();

  return (
    <Box sx={{ mt: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
        <Typography variant="subtitle2" fontWeight={600}>
          Duplicate Detection
        </Typography>
        {!searched && (
          <Button
            variant="outlined"
            size="small"
            startIcon={<Search />}
            onClick={searchDuplicatesHandler}
            disabled={loading || (!hash && !perceptualHash)}
          >
            Search Cheqd Registry
          </Button>
        )}
      </Box>

      {loading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
          <CircularProgress size={24} />
        </Box>
      )}

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {!loading && searched && matches.length === 0 && !error && (
        <Alert severity="info" sx={{ mb: 2 }}>
          No duplicate matches found on Cheqd's Content Registrar.
        </Alert>
      )}

      {!loading && matches.length > 0 && (
        <Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {matches.length} visually similar match{matches.length !== 1 ? 'es' : ''} found on Cheqd's Content Registrar
          </Typography>
          <Stack spacing={2}>
            {matches.map((match, index) => (
              <MatchCard
                key={`${match.did}-${match.resourceId}-${index}`}
                match={match}
                isHighlighted={index === highlightedIndex}
              />
            ))}
          </Stack>
        </Box>
      )}

      {!searched && !loading && (hash || perceptualHash) && (
        <Typography variant="body2" color="text.secondary">
          Click "Search Cheqd Registry" to check for duplicate content registrations.
        </Typography>
      )}
    </Box>
  );
};

