# Phase 4: UI Integration & Match Display

**Status**: 🆕 Not Started  
**Duration**: 2 weeks  
**Dependencies**: Phase 3 ✅

## Goal
Add duplicate detection UI component similar to Adobe's Content Credentials interface, showing matches from Cheqd's Content Registrar.

## UI Requirements

### Component Structure
- **Button**: "Search Cheqd Registry" to trigger duplicate search
- **Loading State**: Show loading spinner during search
- **Results Display**: 
  - Match count header
  - "Visually similar matches found on Cheqd's Content Registrar" message
  - List of matches with thumbnails, filenames, and metadata
  - Highlight best match (exact hash or highest similarity)

### Match Card Display
Each match shows:
- Thumbnail (if `contentUrl` available)
- Filename (`schema:name`)
- "Recorded by {agent}" (`schema:agent`)
- Match type badge (Exact Match / Similar Match)
- Similarity percentage (if perceptual hash match)
- Status badge (pending/verified/published)
- Links:
  - View published content (if `schema:url` exists)
  - View content storage (if service endpoint resolved)
  - DID link

## Implementation Tasks

### Task 4.1: DuplicateMatchesSection Component
- [ ] Create React component for duplicate matches display
- [ ] Integrate with duplicate search API
- [ ] Handle loading and error states
- [ ] **Code Location**: `apps/put-web/src/components/duplicates/DuplicateMatchesSection.tsx`

### Task 4.2: Match Card Component
- [ ] Create MatchCard component for individual matches
- [ ] Display thumbnail, metadata, and links
- [ ] Handle missing data gracefully
- [ ] **Code Location**: `apps/put-web/src/components/duplicates/MatchCard.tsx`

### Task 4.3: Integration with VerificationResult
- [ ] Add DuplicateMatchesSection to VerificationResult component
- [ ] Pass hash and perceptual hash from verification data
- [ ] Style to match existing UI
- [ ] **Code Location**: `apps/put-web/src/components/VerificationResult.tsx`

### Task 4.4: API Client Integration
- [ ] Create API client for duplicate search endpoint
- [ ] Handle errors and retries
- [ ] **Code Location**: `apps/put-web/src/api/duplicates.ts`

## Component Structure

### DuplicateMatchesSection Component
```typescript
interface DuplicateMatchesSectionProps {
  hash?: string;
  perceptualHash?: string;
  metadata?: Record<string, unknown>;
}

const DuplicateMatchesSection: React.FC<DuplicateMatchesSectionProps> = ({
  hash,
  perceptualHash,
}) => {
  const [matches, setMatches] = useState<ContentRegistrationMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const searchDuplicates = async () => {
    // ... implementation
  };

  return (
    <Box>
      {/* Current content info */}
      {/* Search button */}
      {/* Results display */}
    </Box>
  );
};
```

### Match Card Component
```typescript
interface MatchCardProps {
  match: ContentRegistrationMatch;
  isHighlighted?: boolean;
}

const MatchCard: React.FC<MatchCardProps> = ({ match, isHighlighted }) => {
  return (
    <Card variant="outlined" sx={{ /* styling */ }}>
      <CardContent>
        {/* Thumbnail */}
        {/* Metadata */}
        {/* Links */}
      </CardContent>
    </Card>
  );
};
```

## UI Design

### Layout
- Matches displayed in vertical list
- First match (exact or highest similarity) highlighted with border
- Each match card shows:
  - Left: Thumbnail (80x80px)
  - Right: Metadata and links
  - Bottom: Status badges

### Styling
- Match Adobe's Content Credentials style
- Use Material-UI components
- Responsive design for mobile/desktop
- Accessible (WCAG 2.1 AA)

## Acceptance Criteria
- ✅ UI component displays duplicate matches
- ✅ Matches show full metadata from object storage
- ✅ Links to content and storage work correctly
- ✅ UI matches Adobe's Content Credentials style
- ✅ Handles edge cases (no matches, errors, missing data)
- ✅ Accessible and responsive

## Testing
- [ ] Unit tests for components
- [ ] Integration tests with API
- [ ] Visual regression tests
- [ ] Accessibility tests

## Metrics to Track
- UI component load time
- User interaction rate (clicks on "Search Cheqd Registry")
- Match click-through rate
- Content retrieval success rate

## Related ADRs
- ADR 006: Duplicate Detection Strategy
- ADR 028: Two-Tier Storage Architecture

## Next Phase
→ Phase 5: Metrics & Analytics




