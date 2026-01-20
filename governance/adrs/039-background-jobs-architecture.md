# ADR 039: Background Jobs Architecture

**Status**: Accepted  
**Date**: 2025-01-14  
**Deciders**: Core Engineering Team  

## Context

The Open Verifiable Engine has multiple operations that are:
1. **Time-Consuming**: Blockchain transactions (5-10s), ML inference (2-5s), large file processing
2. **Non-Critical to User Response**: Proof anchoring, duplicate detection, notification sending
3. **Failure-Prone**: Network issues, third-party API limits, blockchain congestion
4. **Resource-Intensive**: C2PA processing, perceptual hashing, credential issuance

Running these operations synchronously would:
- Block user requests (poor UX)
- Reduce throughput (can't handle concurrent uploads)
- Fail requests due to transient issues (reliability)
- Waste compute resources (tie up request handlers)

We needed an architecture that:
- Processes long-running tasks asynchronously
- Handles failures gracefully with retries
- Scales independently from API servers
- Provides observability (job status, failures, metrics)
- Minimizes infrastructure complexity

## Decision

We implement a **Phased Background Jobs Architecture**:

### Phase 1: Fire-and-Forget Async (Current)
- No job queue infrastructure
- Async promises with catch blocks
- Non-blocking, fails silently
- Simple, no external dependencies

### Phase 2: Job Queue (Future)
- Add job queue (BullMQ + Redis)
- Retry logic, persistence, monitoring
- Worker processes for job execution
- Incremental migration from Phase 1

### Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                    API Request Handler                        │
│              (Fastify Route Handler)                         │
└────────────────┬─────────────────────────────────────────────┘
                 │
                 ▼
         ┌──────────────────┐
         │  Synchronous      │
         │  Critical Path    │
         │  (User Waits)     │
         ├───────────────────┤
         │ 1. Validate       │
         │ 2. Process        │
         │ 3. Store          │
         │ 4. Create VC      │
         └────────┬──────────┘
                  │
                  ├──→ Return Response (FAST: < 1s)
                  │
                  ▼
         ┌──────────────────┐
         │  Asynchronous     │
         │  Background Jobs  │
         │  (Fire-and-Forget)│
         ├───────────────────┤
         │ • Proof Anchoring │ ← 5-10s (blockchain)
         │ • Duplicate Scan  │ ← 2-5s  (ML/DB)
         │ • Notifications   │ ← 1-2s  (email/webhook)
         │ • C2PA Processing │ ← 3-8s  (PDF signing)
         └───────────────────┘
                  │
            ┌─────┴──────┐
         Success      Failure
            │            │
            ▼            ▼
     ┌──────────┐  ┌──────────┐
     │ Log OK   │  │ Log Warn │
     └──────────┘  └──────────┘
```

### Phase 1: Fire-and-Forget Implementation (Current)

#### Pattern
```typescript
// 1. Synchronous: Critical operations
const result = await processCriticalOperation();

// 2. Return immediately
reply.send({ success: true, result });

// 3. Async: Non-critical operations (fire-and-forget)
backgroundOperation()
  .catch(error => {
    console.warn('Background job failed:', error);
    // Don't fail the request
  });
```

#### Current Background Jobs

##### 1. Proof Anchoring
- **Purpose**: Anchor proofs as DLRs on cheqd blockchain
- **Trigger**: After C2PA signing or PoU credential creation
- **Duration**: 5-10 seconds
- **Implementation**:
  ```typescript
  // apps/server-cloud/src/routes/signing.ts
  if (publish && anchorService && issuerDid.startsWith('did:cheqd:')) {
    anchorService.anchor({
      assetHash: result.assetHash,
      issuerDid,
      type: 'c2pa'
    }).catch(error => {
      console.warn('Anchoring failed:', error);
    });
  }
  ```

##### 2. Duplicate Detection Scan (Future)
- **Purpose**: Scan for duplicates using perceptual hashing
- **Trigger**: After content registration
- **Duration**: 2-5 seconds (depends on DB size)

##### 3. Notification Sending (Future)
- **Purpose**: Send webhooks, emails for events
- **Trigger**: Various events (upload complete, duplicate found, etc.)
- **Duration**: 1-2 seconds

##### 4. ML Processing (Future)
- **Purpose**: Deepfake detection, content classification
- **Trigger**: After upload
- **Duration**: 3-10 seconds (depends on model)

### Phase 2: Job Queue Architecture (Future)

```
┌──────────────────────────────────────────────────────────────┐
│                    API Request Handler                        │
└────────────────┬─────────────────────────────────────────────┘
                 │
                 ▼
         ┌──────────────────┐
         │  Enqueue Job      │
         │  (BullMQ)         │
         └────────┬──────────┘
                  │
                  ▼
         ┌──────────────────────────────┐
         │        Redis Queue            │
         │  (Job Persistence + State)    │
         └──────┬───────────────┬────────┘
                │               │
                ▼               ▼
         ┌──────────┐    ┌──────────┐
         │ Worker 1 │    │ Worker 2 │
         │          │    │          │
         │ Process  │    │ Process  │
         │  Jobs    │    │  Jobs    │
         └──────────┘    └──────────┘
                │               │
                ▼               ▼
         ┌──────────────────────────────┐
         │    Job Results + Metrics      │
         │  (Logs, Status, Retries)      │
         └───────────────────────────────┘
```

#### Job Queue Features

##### Job Definition
```typescript
interface BackgroundJob {
  type: 'proof-anchoring' | 'duplicate-scan' | 'notification' | 'ml-processing';
  priority: 'high' | 'normal' | 'low';
  payload: unknown;
  retries: number;
  timeout: number;
  attempts: number;
  status: 'pending' | 'active' | 'completed' | 'failed';
}
```

##### Job Types

**1. Proof Anchoring Job**
```typescript
{
  type: 'proof-anchoring',
  priority: 'normal',
  payload: {
    assetHash: 'abc123...',
    issuerDid: 'did:cheqd:...',
    type: 'c2pa'
  },
  retries: 3,
  timeout: 30000
}
```

**2. Duplicate Scan Job**
```typescript
{
  type: 'duplicate-scan',
  priority: 'low',
  payload: {
    contentHash: 'abc123...',
    perceptualHashes: {
      soft: '...',
      medium: '...',
      precise: '...'
    }
  },
  retries: 2,
  timeout: 10000
}
```

**3. Notification Job**
```typescript
{
  type: 'notification',
  priority: 'high',
  payload: {
    eventType: 'upload-complete',
    entityId: 'did:key:...',
    webhookUrl: 'https://...',
    data: { ... }
  },
  retries: 3,
  timeout: 5000
}
```

##### Retry Logic
```typescript
const jobOptions = {
  attempts: 3,
  backoff: {
    type: 'exponential',
    delay: 2000  // 2s, 4s, 8s
  },
  removeOnComplete: true,
  removeOnFail: false  // Keep failed jobs for debugging
};
```

##### Worker Implementation
```typescript
// packages/ove-jobs/src/workers/proof-anchoring-worker.ts
export class ProofAnchoringWorker {
  async process(job: Job<ProofAnchoringPayload>) {
    const { assetHash, issuerDid, type } = job.data;
    
    try {
      const result = await this.anchorService.anchor({
        assetHash,
        issuerDid,
        type
      });
      
      return result;  // Job success
    } catch (error) {
      if (error.code === 'INSUFFICIENT_FUNDS') {
        // Don't retry on insufficient funds
        throw new Error('FATAL: Insufficient funds for anchoring');
      }
      
      // Retry on transient errors
      throw error;
    }
  }
}
```

## Rationale

### Why Phased Approach?

**Start Simple**:
- Fire-and-forget works for MVP
- No infrastructure complexity
- Fast to implement and deploy

**Evolve Based on Need**:
- Add job queue when retry logic becomes critical
- Defer complexity until proven necessary
- Learn from production patterns

**Incremental Migration**:
- Can migrate one job type at a time
- No big-bang rewrite
- Reduced risk

### Why Fire-and-Forget for Phase 1?

**Simplicity**:
- No Redis, no BullMQ, no worker processes
- Fewer moving parts
- Easier to reason about

**Current Scale**:
- Low upload volume (< 100/sec)
- Blockchain rarely down
- Acceptable failure rate

**Fast Iteration**:
- Quick to implement
- Easy to test
- Deploy immediately

### Why BullMQ for Phase 2?

**Mature**:
- Battle-tested job queue
- Rich features (retries, priority, delays)
- Good TypeScript support

**Redis-Based**:
- Fast, in-memory queue
- Pub/sub for job events
- Persistence for durability

**Observability**:
- Bull Board UI for monitoring
- Metrics and health checks
- Job history and debugging

## Consequences

### Phase 1 (Current)

#### Positive
- ✅ **Simple**: No infrastructure needed
- ✅ **Fast**: Immediate implementation
- ✅ **Sufficient**: Works for current scale
- ✅ **Non-Blocking**: Users don't wait

#### Negative
- ⚠️ **No Retries**: Failed jobs lost
- ⚠️ **No Status**: Can't query job status
- ⚠️ **No Priority**: All jobs equal priority
- ⚠️ **Silent Failures**: Only logs, no alerts

### Phase 2 (Future)

#### Positive
- ✅ **Reliable**: Automatic retries
- ✅ **Observable**: Job status, metrics
- ✅ **Scalable**: Horizontal worker scaling
- ✅ **Flexible**: Priority, delays, scheduling

#### Negative
- ⚠️ **Complexity**: Redis, workers, monitoring
- ⚠️ **Infrastructure**: More to deploy and maintain
- ⚠️ **Cost**: Redis hosting fees

## Alternatives Considered

### 1. Always Synchronous
- **Rejected**: Blocks user, poor UX, not scalable
- **Reason**: Some operations take too long (5-10s)

### 2. AWS Lambda/Cloud Functions
- **Rejected**: Vendor lock-in, cold starts, complexity
- **Reason**: Want self-hosted option

### 3. Kafka/RabbitMQ
- **Rejected**: Overkill for current needs
- **Reason**: BullMQ simpler, sufficient

### 4. Database-Based Queue
- **Rejected**: Not designed for queueing, locking issues
- **Reason**: Redis more performant for job queue

### 5. Start with Job Queue (Skip Phase 1)
- **Rejected**: Premature optimization
- **Reason**: Fire-and-forget sufficient for MVP

## Implementation Details

### Current Jobs (Phase 1)

**1. Proof Anchoring** (Implemented):
```typescript
// apps/server-cloud/src/routes/signing.ts:270-286
if (publish && anchorService && issuerDid.startsWith('did:cheqd:')) {
  anchorService.anchor({ assetHash, issuerDid, type: 'c2pa' })
    .catch(error => console.warn('Anchoring failed:', error));
}
```

**2. Duplicate Scan** (Planned):
```typescript
// After content registration
duplicateService.scanForDuplicates({ contentHash, perceptualHashes })
  .catch(error => console.warn('Duplicate scan failed:', error));
```

**3. Notifications** (Planned):
```typescript
// After upload complete
notificationService.sendWebhook({ entityId, event: 'upload-complete', data })
  .catch(error => console.warn('Notification failed:', error));
```

### Future Jobs (Phase 2)

**Queue Setup**:
```typescript
// packages/ove-jobs/src/queue.ts
import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';

const connection = new Redis(process.env.REDIS_URL);

export const proofAnchoringQueue = new Queue('proof-anchoring', { connection });
export const duplicateScanQueue = new Queue('duplicate-scan', { connection });
export const notificationQueue = new Queue('notification', { connection });
```

**Enqueue Job**:
```typescript
await proofAnchoringQueue.add('anchor', {
  assetHash,
  issuerDid,
  type: 'c2pa'
}, {
  attempts: 3,
  backoff: { type: 'exponential', delay: 2000 },
  priority: 1
});
```

**Worker**:
```typescript
// packages/ove-jobs/src/workers/proof-anchoring.ts
const worker = new Worker('proof-anchoring', async (job) => {
  const { assetHash, issuerDid, type } = job.data;
  return await anchorService.anchor({ assetHash, issuerDid, type });
}, { connection });
```

## Migration Path (Phase 1 → Phase 2)

### Step 1: Add Job Queue Infrastructure
- Deploy Redis
- Add BullMQ dependency
- Create queue classes

### Step 2: Migrate Proof Anchoring
- Create ProofAnchoringWorker
- Replace fire-and-forget with queue.add()
- Monitor success rate

### Step 3: Migrate Other Jobs
- One job type at a time
- Duplicate scan → Notifications → ML
- Validate each migration

### Step 4: Remove Fire-and-Forget
- Once all jobs migrated
- Clean up old patterns
- Update documentation

## Monitoring & Observability

### Phase 1 (Logs)
```typescript
console.warn('Background job failed:', {
  jobType: 'proof-anchoring',
  assetHash,
  error: error.message
});
```

### Phase 2 (Metrics + Dashboard)

**Metrics**:
- Jobs completed/failed per hour
- Average job duration
- Retry rate
- Queue depth

**Dashboard** (Bull Board):
- Active jobs
- Failed jobs (with errors)
- Job history
- Retry attempts

**Alerts**:
- High failure rate (> 10%)
- Queue depth growing (> 1000 jobs)
- Worker health (process crashes)

## Testing Strategy

### Unit Tests
- Mock background operations
- Test error handling
- Verify non-blocking behavior

### Integration Tests
- Test with real dependencies
- Verify async execution
- Test failure scenarios

### Load Tests
- Burst of 100 concurrent uploads
- Verify jobs don't block requests
- Monitor job completion rate

## Future Enhancements

1. **Job Scheduling**: Cron-like scheduled jobs
2. **Job Chaining**: Job A completes → trigger Job B
3. **Batch Jobs**: Process N items in single job
4. **Job Events**: Webhooks when jobs complete
5. **Dead Letter Queue**: Manual intervention for failed jobs
6. **Job Cancellation**: Cancel pending jobs
7. **Rate Limiting**: Limit jobs per second to external APIs

## References

- **Implementation**:
  - Current Pattern: `apps/server-cloud/src/routes/signing.ts` (line 270-286)
  - Anchor Service: `packages/ove-studio-client/src/index.ts` (line 245-324)
- **Future Implementation**:
  - BullMQ: https://docs.bullmq.io/
  - Bull Board: https://github.com/felixmosh/bull-board
- **Related ADRs**:
  - ADR-020: Proof Anchoring via DLRs - Anchoring mechanism
  - ADR-038: C2PA Processing Architecture - PDF signing as background job
  - ADR-040: Content Registration Service - Duplicate scan as background job
- **Patterns**:
  - [Background Jobs Pattern](https://microservices.io/patterns/data/saga.html)
  - [Retry Pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/retry)

---

**This ADR establishes the background jobs architecture that enables non-blocking async operations with a phased approach from simple fire-and-forget to a robust job queue system.**

