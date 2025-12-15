# Phase 6: X.402 Payment Integration

**Status**: 🆕 Not Started  
**Duration**: 2-3 weeks  
**Dependencies**: Phase 5 ✅, EPIC 3 (X.402 + USDC) ✅

## Goal
Integrate duplicate detection with X.402 payment flow, enabling payment-gated access to duplicate match details and verification dossiers.

## Architecture

### Payment-Gated Duplicate Detection
1. **Free Tier**: Show match count and basic metadata (no full credentials)
2. **Paid Tier**: Show full match details, envelope data, and verification dossiers
3. **X.402 Integration**: Use X.402 offers for payment-gated access

### Flow
```
User queries duplicates
  ↓
System returns match count + basic info (free)
  ↓
User clicks "View Full Details" → X.402 offer shown
  ↓
User pays via USDC → Payment receipt generated
  ↓
System unlocks full match details + verification dossier
```

## Implementation Tasks

### Task 6.1: Payment-Gated Duplicate Query
- [ ] Modify duplicate query to return basic info for free users
- [ ] Require payment for full credential data
- [ ] **Code Location**: `packages/ove-storage/src/services/duplicate-query-service.ts`

### Task 6.2: X.402 Offer Generation for Duplicates
- [ ] Generate X.402 offers for duplicate match access
- [ ] Include match count and preview in offer
- [ ] Set pricing based on number of matches
- [ ] **Code Location**: `packages/ove-x402/src/duplicate-offer-builder.ts`

### Task 6.3: Payment Verification & Unlock
- [ ] Verify USDC payment for duplicate access
- [ ] Unlock full match details after payment
- [ ] Provide decrypted verification dossier
- [ ] **Code Location**: `apps/server-cloud/src/services/payment/duplicate-unlock-service.ts`

### Task 6.4: UI Payment Flow
- [ ] Add payment prompt to duplicate matches UI
- [ ] Show X.402 offer details
- [ ] Integrate wallet connection
- [ ] Display unlocked content after payment
- [ ] **Code Location**: `apps/put-web/src/components/duplicates/PaymentGatedMatches.tsx`

### Task 6.5: Payment Metrics Integration
- [ ] Track payment-gated duplicate queries
- [ ] Track payment completion rate
- [ ] Track revenue per entity from duplicate access
- [ ] **Code Location**: `packages/ove-analytics/src/metrics-collector.ts`

## Payment Flow Details

### Free Tier Response
```typescript
interface FreeTierDuplicateResponse {
  matchCount: number;
  preview: {
    hasExactMatch: boolean;
    highestSimilarity: number;
    matchTypes: ('hash.match' | 'phash.similarity')[];
  };
  paymentRequired: true;
  offerId: string;
  x402Offer: {
    price: string;
    currency: 'USDC';
    description: string;
  };
}
```

### Paid Tier Response
```typescript
interface PaidTierDuplicateResponse {
  matchCount: number;
  matches: ContentRegistrationMatch[]; // Full details
  verificationDossier: {
    // Encrypted dossier with full evidence
  };
  paymentReceipt: {
    txHash: string;
    timestamp: string;
  };
}
```

## Integration with EPIC 3
This phase integrates with:
- **Story 3.1**: X.402 Offer Creator (for duplicate match offers)
- **Story 3.2**: Encrypted Dossier Packaging (for verification dossiers)
- **Story 3.3**: USDC Payment (for payment processing)
- **Story 3.4**: Payment Receipt → Unlock Logic (for unlocking match details)
- **Story 3.5**: Record of Payment in TrustRecord (for payment tracking)

## Acceptance Criteria
- ✅ Free users see match count and basic info
- ✅ Paid users can access full match details
- ✅ X.402 payment flow integrated
- ✅ Payment unlocks verification dossiers
- ✅ Payment metrics tracked
- ✅ Payment receipts stored in trust records

## Metrics to Track
- **Payment-Gated Queries**: Number of duplicate queries requiring payment
- **Payment Completion Rate**: Completed payments / payment offers
- **Revenue from Duplicate Access**: Total revenue from duplicate match payments
- **Average Payment per Query**: Revenue / payment-gated queries

## Related ADRs
- ADR 031: X.402 Payment Integration (to be created)
- EPIC 3 Stories: X.402 + USDC implementation

## Next Phase
→ Complete! All phases finished.




