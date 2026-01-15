// @ts-nocheck
import type { FastifyRequest, FastifyReply } from 'fastify';

/**
 * Rate limiter state (in-memory, can be replaced with Redis in production)
 */
interface RateLimitState {
  count: number;
  resetAt: number;
}

/**
 * Rate limiter storage (in-memory)
 * In production, use Redis or similar distributed cache
 */
class RateLimiterStore {
  private store = new Map<string, RateLimitState>();

  get(key: string): RateLimitState | undefined {
    const state = this.store.get(key);
    if (state && Date.now() > state.resetAt) {
      // Expired, remove it
      this.store.delete(key);
      return undefined;
    }
    return state;
  }

  set(key: string, state: RateLimitState): void {
    this.store.set(key, state);
  }

  increment(key: string, windowMs: number): number {
    const state = this.get(key);
    const now = Date.now();

    if (!state) {
      // First request in window
      this.set(key, { count: 1, resetAt: now + windowMs });
      return 1;
    }

    // Increment existing count
    state.count++;
    return state.count;
  }
}

/**
 * Rate limiter configuration
 */
export interface RateLimiterConfig {
  maxRequests: number;  // Max requests per window
  windowMs: number;      // Time window in milliseconds
  keyGenerator?: (req: FastifyRequest) => string;  // Custom key generator
}

/**
 * Rate Limiter Middleware
 * Story 4.3: Velocity Checks
 * 
 * Detects if an entity is uploading faster than humanly possible.
 * Flags high_velocity_upload if > 10 uploads/minute.
 */
export function createRateLimiter(config: RateLimiterConfig) {
  const store = new RateLimiterStore();
  const { maxRequests, windowMs, keyGenerator } = config;

  return async (req: FastifyRequest, reply: FastifyReply) => {
    // Generate key (default: use entityId or IP)
    const key = keyGenerator 
      ? keyGenerator(req)
      : (req.user?.entityId as string) || req.ip || 'unknown';

    const count = store.increment(key, windowMs);

    // Add rate limit headers
    reply.header('X-RateLimit-Limit', maxRequests.toString());
    reply.header('X-RateLimit-Remaining', Math.max(0, maxRequests - count).toString());

    // Check if limit exceeded
    if (count > maxRequests) {
      const state = store.get(key);
      const resetAt = state?.resetAt || Date.now() + windowMs;
      const resetIn = Math.ceil((resetAt - Date.now()) / 1000);

      reply.header('X-RateLimit-Reset', new Date(resetAt).toISOString());
      
      return reply.code(429).send({
        error: 'Rate limit exceeded',
        code: 'RATE_LIMIT_EXCEEDED',
        message: `Too many requests. Limit: ${maxRequests} per ${windowMs / 1000}s. Try again in ${resetIn}s.`,
        retryAfter: resetIn
      });
    }

    // Attach velocity info to request for risk analyzer
    (req as FastifyRequest & { velocity?: { count: number; maxRequests: number; windowMs: number } }).velocity = {
      count,
      maxRequests,
      windowMs,
      isHighVelocity: count > maxRequests * 0.8  // > 80% of limit
    };
  };
}

/**
 * Default rate limiter for uploads: 10 requests per minute
 * Story 4.3: Flag high_velocity_upload if > 10 uploads/minute
 */
export const uploadRateLimiter = createRateLimiter({
  maxRequests: 10,
  windowMs: 60 * 1000,  // 1 minute
  keyGenerator: (req) => {
    // Use entityId if available, fallback to IP
    return (req.user?.entityId as string) || req.ip || 'unknown';
  }
});













