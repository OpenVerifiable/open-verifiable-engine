// @ts-nocheck
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { FastifyRequest, FastifyReply } from 'fastify';
import { createRateLimiter, uploadRateLimiter } from '../rate-limiter.js';

describe('Rate Limiter', () => {
  let request: FastifyRequest;
  let reply: FastifyReply;

  beforeEach(() => {
    vi.useFakeTimers();
    
    // Create minimal request/reply objects without heavy mocking
    request = {
      ip: '127.0.0.1',
    } as Partial<FastifyRequest> as FastifyRequest;

    const headers: Record<string, string> = {};
    const sentData: Array<Record<string, unknown>> = [];
    
    reply = {
      header: (name: string, value: string) => {
        headers[name] = value;
        return reply;
      },
      code: (statusCode: number) => {
        (reply as FastifyReply & { statusCode?: number }).statusCode = statusCode;
        return reply;
      },
      send: (data: Record<string, unknown>) => {
        sentData.push(data);
        return reply;
      },
    } as FastifyReply;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('createRateLimiter', () => {
    it('should allow requests within limit', async () => {
      const limiter = createRateLimiter({
        maxRequests: 5,
        windowMs: 60000, // 1 minute
      });

      // Make 5 requests (within limit)
      for (let i = 0; i < 5; i++) {
        await limiter(request, reply);
        expect((reply as FastifyReply & { statusCode?: number }).statusCode).not.toBe(429);
      }
    });

    it('should block requests exceeding limit', async () => {
      const limiter = createRateLimiter({
        maxRequests: 3,
        windowMs: 60000,
      });

      // Make 3 requests (within limit)
      for (let i = 0; i < 3; i++) {
        await limiter(request, reply);
      }

      // 4th request should be blocked
      await limiter(request, reply);

      expect((reply as FastifyReply & { statusCode?: number }).statusCode).toBe(429);
    });

    it('should reset window after expiration', async () => {
      const limiter = createRateLimiter({
        maxRequests: 2,
        windowMs: 60000, // 1 minute
      });

      // Make 2 requests (at limit)
      await limiter(request, reply);
      await limiter(request, reply);

      // 3rd request should be blocked
      await limiter(request, reply);
      expect((reply as FastifyReply & { statusCode?: number }).statusCode).toBe(429);

      // Advance time past window
      vi.advanceTimersByTime(60001);

      // Create new reply for next request
      const newReply = {
        header: () => newReply,
        code: (statusCode: number) => {
          (newReply as FastifyReply & { statusCode?: number }).statusCode = statusCode;
          return newReply;
        },
        send: () => newReply,
      } as Partial<FastifyReply> as FastifyReply;

      // Should allow requests again
      await limiter(request, newReply);
      expect((newReply as FastifyReply & { statusCode?: number }).statusCode).not.toBe(429);
    });

    it('should use custom key generator', async () => {
      let keyGeneratorCalled = false;
      const customKeyGenerator = (req: FastifyRequest) => {
        keyGeneratorCalled = true;
        return `custom-${req.ip}`;
      };
      
      const limiter = createRateLimiter({
        maxRequests: 2,
        windowMs: 60000,
        keyGenerator: customKeyGenerator,
      });

      await limiter(request, reply);

      expect(keyGeneratorCalled).toBe(true);
    });

    it('should calculate velocity correctly', async () => {
      const limiter = createRateLimiter({
        maxRequests: 10,
        windowMs: 60000,
      });

      // Make 5 requests
      for (let i = 0; i < 5; i++) {
        await limiter(request, reply);
      }

      expect((request as FastifyRequest & { velocity?: { count?: number; maxRequests?: number; windowMs?: number; isHighVelocity?: boolean } }).velocity).toBeDefined();
      expect((request as FastifyRequest & { velocity?: { count?: number; maxRequests?: number; windowMs?: number } }).velocity?.count).toBe(5);
      expect((request as FastifyRequest & { velocity?: { count?: number; maxRequests?: number; windowMs?: number } }).velocity?.maxRequests).toBe(10);
      expect((request as FastifyRequest & { velocity?: { count?: number; maxRequests?: number; windowMs?: number } }).velocity?.windowMs).toBe(60000);
    });

    it('should set rate limit headers', async () => {
      const limiter = createRateLimiter({
        maxRequests: 10,
        windowMs: 60000,
      });

      const headers: Record<string, string> = {};
      const replyWithHeaders = {
        header: (name: string, value: string) => {
          headers[name] = value;
          return replyWithHeaders;
        },
        code: () => replyWithHeaders,
        send: () => replyWithHeaders,
      } as Partial<FastifyReply> as FastifyReply;

      await limiter(request, replyWithHeaders);

      expect(headers['X-RateLimit-Limit']).toBe('10');
      expect(headers['X-RateLimit-Remaining']).toBeDefined();
    });

    it('should set correct remaining count in headers', async () => {
      const limiter = createRateLimiter({
        maxRequests: 10,
        windowMs: 60000,
      });

      const headers: Record<string, string> = {};
      const replyWithHeaders = {
        header: (name: string, value: string) => {
          headers[name] = value;
          return replyWithHeaders;
        },
        code: () => replyWithHeaders,
        send: () => replyWithHeaders,
      } as Partial<FastifyReply> as FastifyReply;

      // Make 3 requests
      for (let i = 0; i < 3; i++) {
        await limiter(request, replyWithHeaders);
      }

      // Should show 7 remaining (10 - 3)
      expect(headers['X-RateLimit-Remaining']).toBe('7');
    });

    it('should return 429 when limit exceeded', async () => {
      const limiter = createRateLimiter({
        maxRequests: 2,
        windowMs: 60000,
      });

      const sentData: Array<Record<string, unknown>> = [];
      const replyWithSend = {
        header: () => replyWithSend,
        code: (statusCode: number) => {
          (replyWithSend as FastifyReply & { statusCode?: number }).statusCode = statusCode;
          return replyWithSend;
        },
        send: (data: Record<string, unknown>) => {
          sentData.push(data);
          return replyWithSend;
        },
      } as Partial<FastifyReply> as FastifyReply;

      // Make 3 requests (exceeds limit)
      await limiter(request, replyWithSend);
      await limiter(request, replyWithSend);
      await limiter(request, replyWithSend);

      expect((replyWithSend as FastifyReply & { statusCode?: number }).statusCode).toBe(429);
      expect(sentData[0]).toMatchObject({
        error: 'Rate limit exceeded',
        code: 'RATE_LIMIT_EXCEEDED',
      });
      expect(sentData[0].retryAfter).toBeGreaterThan(0);
    });

    it('should attach velocity info to request', async () => {
      const limiter = createRateLimiter({
        maxRequests: 10,
        windowMs: 60000,
      });

      await limiter(request, reply);

      expect((request as FastifyRequest & { velocity?: { count?: number; maxRequests?: number; windowMs?: number; isHighVelocity?: boolean } }).velocity).toBeDefined();
      expect((request as FastifyRequest & { velocity?: { count?: number; maxRequests?: number; windowMs?: number; isHighVelocity?: boolean } }).velocity).toHaveProperty('count');
      expect((request as FastifyRequest & { velocity?: { count?: number; maxRequests?: number; windowMs?: number; isHighVelocity?: boolean } }).velocity).toHaveProperty('maxRequests');
      expect((request as FastifyRequest & { velocity?: { count?: number; maxRequests?: number; windowMs?: number; isHighVelocity?: boolean } }).velocity).toHaveProperty('windowMs');
      expect((request as FastifyRequest & { velocity?: { count?: number; maxRequests?: number; windowMs?: number; isHighVelocity?: boolean } }).velocity).toHaveProperty('isHighVelocity');
    });

    it('should flag high velocity (>80% of limit)', async () => {
      const limiter = createRateLimiter({
        maxRequests: 10,
        windowMs: 60000,
      });

      // Make 9 requests (90% of limit)
      for (let i = 0; i < 9; i++) {
        await limiter(request, reply);
      }

      expect((request as FastifyRequest & { velocity?: { isHighVelocity?: boolean } }).velocity?.isHighVelocity).toBe(true);
    });

    it('should not flag high velocity when below 80%', async () => {
      const limiter = createRateLimiter({
        maxRequests: 10,
        windowMs: 60000,
      });

      // Make 7 requests (70% of limit)
      for (let i = 0; i < 7; i++) {
        await limiter(request, reply);
      }

      expect((request as FastifyRequest & { velocity?: { isHighVelocity?: boolean } }).velocity?.isHighVelocity).toBe(false);
    });

    it('should use entityId when available', async () => {
      const limiter = createRateLimiter({
        maxRequests: 10,
        windowMs: 60000,
      });

      (request as FastifyRequest & { user?: { entityId?: string }; ip?: string }).user = { entityId: 'did:test:123' };

      await limiter(request, reply);

      // Make another request with different IP but same entityId
      const request2 = {
        ...request,
        ip: '192.168.1.1',
      } as FastifyRequest;

      await limiter(request2, reply);

      // Should count as same user (entityId takes precedence)
      expect((request2 as FastifyRequest & { velocity?: { count?: number } }).velocity?.count).toBe(2);
    });

    it('should fallback to IP when entityId missing', async () => {
      const limiter = createRateLimiter({
        maxRequests: 10,
        windowMs: 60000,
      });

      (request as FastifyRequest & { user?: { entityId?: string }; ip?: string }).user = undefined;
      (request as FastifyRequest & { user?: { entityId?: string }; ip?: string }).ip = '192.168.1.1';

      await limiter(request, reply);

      expect((request as FastifyRequest & { velocity?: { count?: number } }).velocity?.count).toBe(1);
    });

    it('should fallback to unknown when IP missing', async () => {
      const limiter = createRateLimiter({
        maxRequests: 10,
        windowMs: 60000,
      });

      (request as FastifyRequest & { user?: { entityId?: string }; ip?: string }).user = undefined;
      (request as FastifyRequest & { user?: { entityId?: string }; ip?: string }).ip = undefined;

      await limiter(request, reply);

      expect((request as FastifyRequest & { velocity?: { count?: number } }).velocity?.count).toBe(1);
    });

    it('should set X-RateLimit-Reset header when limit exceeded', async () => {
      const limiter = createRateLimiter({
        maxRequests: 2,
        windowMs: 60000,
      });

      const headers: Record<string, string> = {};
      const replyWithHeaders = {
        header: (name: string, value: string) => {
          headers[name] = value;
          return replyWithHeaders;
        },
        code: () => replyWithHeaders,
        send: () => replyWithHeaders,
      } as Partial<FastifyReply> as FastifyReply;

      // Make 3 requests (exceeds limit)
      await limiter(request, replyWithHeaders);
      await limiter(request, replyWithHeaders);
      await limiter(request, replyWithHeaders);

      expect(headers['X-RateLimit-Reset']).toBeDefined();
      expect(headers['X-RateLimit-Reset']).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });
  });

  describe('uploadRateLimiter', () => {
    it('should be configured with 10 requests per minute', async () => {
      const sentData: Array<Record<string, unknown>> = [];
      const replyWithSend = {
        header: () => replyWithSend,
        code: (statusCode: number) => {
          (replyWithSend as FastifyReply & { statusCode?: number }).statusCode = statusCode;
          return replyWithSend;
        },
        send: (data: Record<string, unknown>) => {
          sentData.push(data);
          return replyWithSend;
        },
      } as Partial<FastifyReply> as FastifyReply;

      // Make 10 requests (at limit)
      for (let i = 0; i < 10; i++) {
        await uploadRateLimiter(request, replyWithSend);
      }

      // 11th request should be blocked
      await uploadRateLimiter(request, replyWithSend);

      expect((replyWithSend as FastifyReply & { statusCode?: number }).statusCode).toBe(429);
    });

    it('should use entityId when available', async () => {
      (request as FastifyRequest & { user?: { entityId?: string }; ip?: string }).user = { entityId: 'did:test:123' };

      await uploadRateLimiter(request, reply);

      expect((request as FastifyRequest & { velocity?: { count?: number } }).velocity?.count).toBe(1);
    });

    it('should fallback to IP when entityId missing', async () => {
      (request as FastifyRequest & { user?: { entityId?: string }; ip?: string }).user = undefined;
      (request as FastifyRequest & { user?: { entityId?: string }; ip?: string }).ip = '192.168.1.1';

      await uploadRateLimiter(request, reply);

      expect((request as FastifyRequest & { velocity?: { count?: number } }).velocity?.count).toBe(1);
    });
  });
});
