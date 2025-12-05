import { Box, Typography, Card, CardContent, Chip, Link, Stack } from '@mui/material';
import { CheckCircle, Link as LinkIcon, VerifiedUser } from '@mui/icons-material';
import type { ContentRegistrationMatch } from '../../api/duplicates.js';

interface MatchCardProps {
  match: ContentRegistrationMatch;
  isHighlighted?: boolean;
}

export const MatchCard = ({ match, isHighlighted }: MatchCardProps) => {
  // Format similarity as percentage
  const similarityPercent = match.similarity
    ? `${Math.round(match.similarity * 100)}%`
    : null;

  // Format registered date
  const registeredDate = match.registeredAt
    ? new Date(match.registeredAt).toLocaleDateString()
    : null;

  // Extract filename from DID or use resource ID
  const filename = match.resourceId || match.did.split(':').pop() || 'Unknown';

  return (
    <Card
      variant="outlined"
      sx={{
        border: isHighlighted ? '2px solid' : '1px solid',
        borderColor: isHighlighted ? 'primary.main' : 'divider',
        bgcolor: isHighlighted ? 'action.hover' : 'background.paper',
      }}
    >
      <CardContent sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
          {/* Thumbnail */}
          <Box
            sx={{
              width: 80,
              height: 80,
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
            {match.contentUrl ? (
              <Box
                component="img"
                src={match.contentUrl}
                alt={filename}
                sx={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                }}
                onError={(e) => {
                  // Hide image on error
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
            ) : (
              <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center', p: 1 }}>
                No preview
              </Typography>
            )}
          </Box>

          {/* Match Details */}
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, flexWrap: 'wrap' }}>
              <Typography variant="subtitle1" fontWeight={600} noWrap sx={{ flex: 1, minWidth: 0 }}>
                {filename}
              </Typography>
              
              {/* Match Type Badge */}
              <Chip
                label={match.evidenceType === 'hash.match' ? 'Exact Match' : 'Similar Match'}
                size="small"
                color={match.evidenceType === 'hash.match' ? 'success' : 'primary'}
                sx={{ height: 20, fontSize: '0.7rem' }}
              />
              
              {/* Similarity Badge */}
              {match.evidenceType === 'phash.similarity' && similarityPercent && (
                <Chip
                  label={`${similarityPercent} similar`}
                  size="small"
                  variant="outlined"
                  sx={{ height: 20, fontSize: '0.7rem' }}
                />
              )}
            </Box>

            {/* DID/Agent Info */}
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
              Recorded by: {match.did}
            </Typography>

            {/* Registered Date */}
            {registeredDate && (
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                Registered: {registeredDate}
              </Typography>
            )}

            {/* Status and Verification */}
            <Stack direction="row" spacing={1} sx={{ mb: 1, flexWrap: 'wrap' }}>
              {match.dlrVerified && (
                <Chip
                  icon={<CheckCircle />}
                  label="DLR Verified"
                  size="small"
                  color="success"
                  sx={{ height: 20, fontSize: '0.65rem' }}
                />
              )}
              {match.isPubliclyAccessible && (
                <Chip
                  icon={<VerifiedUser />}
                  label="Public"
                  size="small"
                  color="info"
                  sx={{ height: 20, fontSize: '0.65rem' }}
                />
              )}
            </Stack>

            {/* Links */}
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
              {match.publicUrl && (
                <Link
                  href={match.publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  sx={{ display: 'flex', alignItems: 'center', gap: 0.5, fontSize: '0.75rem' }}
                >
                  <LinkIcon sx={{ fontSize: 14 }} />
                  View Published
                </Link>
              )}
              {match.contentUrl && (
                <Link
                  href={match.contentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  sx={{ display: 'flex', alignItems: 'center', gap: 0.5, fontSize: '0.75rem' }}
                >
                  <LinkIcon sx={{ fontSize: 14 }} />
                  View Content
                </Link>
              )}
              {match.serviceEndpoints && match.serviceEndpoints.length > 0 && (
                <Link
                  href={match.serviceEndpoints[0]}
                  target="_blank"
                  rel="noopener noreferrer"
                  sx={{ display: 'flex', alignItems: 'center', gap: 0.5, fontSize: '0.75rem' }}
                >
                  <LinkIcon sx={{ fontSize: 14 }} />
                  View Storage
                </Link>
              )}
              <Link
                href={`https://explorer.cheqd.io/identities/${match.did}`}
                target="_blank"
                rel="noopener noreferrer"
                sx={{ display: 'flex', alignItems: 'center', gap: 0.5, fontSize: '0.75rem' }}
              >
                <LinkIcon sx={{ fontSize: 14 }} />
                DID
              </Link>
            </Stack>
          </Box>
        </Box>
      </CardContent>
    </Card>
  );
};

