# Phase 5: Metrics & Analytics

**Status**: 🆕 Not Started  
**Duration**: 1-2 weeks  
**Dependencies**: Phase 4 ✅

## Goal
Track and report metrics on content registrations, public accessibility, and verification activity using the minimal database approach.

## Metrics Categories

### 1. Content Registration Metrics
- **Total Registrations**: Count of Content Registration credentials stored
- **Registrations by Entity**: Count per `entity_id`
- **Registrations by Custodian**: Count per `custodian_id`
- **Registration Status Distribution**: pending / verified / published counts

### 2. Public Accessibility Metrics
- **Publicly Accessible Content**: Count where `is_publicly_accessible = true`
- **Public vs Private Ratio**: Public registrations / Total registrations
- **Public Content by Entity**: Public registrations per entity
- **Storage Path Distribution**: Distribution of storage paths

### 3. Verification & Duplicate Detection Metrics
- **Duplicate Queries**: Number of duplicate search requests
- **Matches Found**: Average matches per query
- **Exact Matches**: Count of exact hash matches
- **Similar Matches**: Count of perceptual hash matches
- **Match Click-Through**: User interactions with match results

### 4. X.402 Payment Metrics (Phase 6)
- **Verification Requests**: Number of verification requests
- **Payment-Gated Verifications**: Verifications requiring payment
- **Payment Completion Rate**: Completed payments / payment offers
- **Revenue per Entity**: Payment revenue by entity

## Implementation Tasks

### Task 5.1: Metrics Collection Service
- [ ] Create metrics collection service
- [ ] Track registration events
- [ ] Track duplicate query events
- [ ] Track verification events
- [ ] **Code Location**: `packages/ove-analytics/src/metrics-collector.ts`

### Task 5.2: Metrics Queries
- [ ] Create SQL queries for aggregated metrics
- [ ] Use existing `content_registration_index` table (no new tables)
- [ ] Support filtering by entity, custodian, time range
- [ ] **Code Location**: `packages/ove-analytics/src/metrics-queries.ts`

### Task 5.3: Metrics API Endpoint
- [ ] Create `/api/v1/metrics` endpoint
- [ ] Return aggregated metrics
- [ ] Support filtering by entity, custodian, time range
- [ ] **Code Location**: `apps/server-cloud/src/routes/metrics.ts`

### Task 5.4: Metrics Dashboard (Optional)
- [ ] Create simple metrics dashboard
- [ ] Display key metrics
- [ ] **Code Location**: `apps/put-web/src/pages/MetricsDashboard.tsx`

## Database Queries for Metrics

### Total Content Registrations
```sql
SELECT COUNT(*) FROM content_registration_index;
```

### Publicly Accessible Content
```sql
SELECT COUNT(*) FROM content_registration_index 
WHERE is_publicly_accessible = true;
```

### Registrations by Entity
```sql
SELECT entity_id, COUNT(*) as registration_count
FROM content_registration_index
GROUP BY entity_id
ORDER BY registration_count DESC;
```

### Public vs Private Ratio
```sql
SELECT 
  COUNT(*) FILTER (WHERE is_publicly_accessible = true) as public_count,
  COUNT(*) FILTER (WHERE is_publicly_accessible = false) as private_count,
  COUNT(*) as total_count,
  ROUND(100.0 * COUNT(*) FILTER (WHERE is_publicly_accessible = true) / COUNT(*), 2) as public_percentage
FROM content_registration_index;
```

### Duplicate Query Metrics
```sql
-- This would require a separate query_log table or event tracking
-- For now, track in application metrics service
```

## Metrics Storage Strategy
**Following OVE's minimal database approach**:
- **No separate metrics tables**: Use `content_registration_index` table for aggregations
- **Real-time queries**: Calculate metrics on-demand from index
- **Optional caching**: Cache aggregated metrics if performance needed
- **No duplication**: Metrics derived from existing index, no redundant storage

## Acceptance Criteria
- ✅ Metrics collection service functional
- ✅ Key metrics queryable via API
- ✅ Metrics dashboard displays core metrics (optional)
- ✅ All metrics align with OVE's minimal database approach
- ✅ No additional database tables created

## Performance Considerations
- **Query Performance**: Use indexes for fast aggregations
- **Caching**: Cache frequently accessed metrics
- **Time-based Queries**: Support efficient time-range filtering

## Metrics API Response Format
```typescript
interface MetricsResponse {
  registrations: {
    total: number;
    byEntity: Record<string, number>;
    byCustodian: Record<string, number>;
    byStatus: {
      pending: number;
      verified: number;
      published: number;
    };
  };
  publicAccessibility: {
    publicCount: number;
    privateCount: number;
    publicPercentage: number;
  };
  duplicateDetection: {
    totalQueries: number;
    averageMatches: number;
    exactMatches: number;
    similarMatches: number;
  };
}
```

## Related ADRs
- ADR 028: Two-Tier Storage Architecture
- ADR 006: Duplicate Detection Strategy

## Next Phase
→ Phase 6: X.402 Payment Integration




