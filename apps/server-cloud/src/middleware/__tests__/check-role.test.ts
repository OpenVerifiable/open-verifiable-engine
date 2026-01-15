// @ts-nocheck
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { FastifyRequest, FastifyReply } from 'fastify';
import { checkRole } from '../check-role.js';

describe('checkRole middleware', () => {
  let mockRequest: Partial<FastifyRequest>;
  let mockReply: Partial<FastifyReply>;

  beforeEach(() => {
    mockRequest = {
      auth: undefined,
    };
    mockReply = {
      code: vi.fn().mockReturnThis(),
      send: vi.fn().mockReturnThis(),
    };
  });

  it('should allow access when user has required role', async () => {
    mockRequest.auth = {
      userId: 'user-123',
      tenantId: 'tenant-456',
      roles: ['FeedbackAdmin', 'User'],
      type: 'jwt',
    } as Partial<FastifyRequest & { auth?: { userId?: string; roles?: string[]; type?: string } }>;

    const middleware = checkRole('FeedbackAdmin');
    const result = await middleware(mockRequest as FastifyRequest, mockReply as FastifyReply);

    expect(mockReply.code).not.toHaveBeenCalled();
    expect(mockReply.send).not.toHaveBeenCalled();
    expect(result).toBeUndefined();
  });

  it('should return 401 when user is not authenticated', async () => {
    mockRequest.auth = undefined;

    const middleware = checkRole('FeedbackAdmin');
    await middleware(mockRequest as FastifyRequest, mockReply as FastifyReply);

    expect(mockReply.code).toHaveBeenCalledWith(401);
    expect(mockReply.send).toHaveBeenCalledWith({
      error: 'Authentication required',
      code: 'UNAUTHORIZED',
    });
  });

  it('should return 401 when auth exists but no userId', async () => {
    mockRequest.auth = {
      tenantId: 'tenant-456',
      roles: ['User'],
      type: 'jwt',
    } as Partial<FastifyRequest & { auth?: { userId?: string; roles?: string[]; type?: string } }>;

    const middleware = checkRole('FeedbackAdmin');
    await middleware(mockRequest as FastifyRequest, mockReply as FastifyReply);

    expect(mockReply.code).toHaveBeenCalledWith(401);
    expect(mockReply.send).toHaveBeenCalledWith({
      error: 'Authentication required',
      code: 'UNAUTHORIZED',
    });
  });

  it('should return 403 when user lacks required role', async () => {
    mockRequest.auth = {
      userId: 'user-123',
      tenantId: 'tenant-456',
      roles: ['User'],
      type: 'jwt',
    } as Partial<FastifyRequest & { auth?: { userId?: string; roles?: string[]; type?: string } }>;

    const middleware = checkRole('FeedbackAdmin');
    await middleware(mockRequest as FastifyRequest, mockReply as FastifyReply);

    expect(mockReply.code).toHaveBeenCalledWith(403);
    expect(mockReply.send).toHaveBeenCalledWith({
      error: 'Access denied. Required role: FeedbackAdmin',
      code: 'INSUFFICIENT_PERMISSIONS',
    });
  });

  it('should work with multiple roles when user has one of them', async () => {
    mockRequest.auth = {
      userId: 'user-123',
      tenantId: 'tenant-456',
      roles: ['User', 'FeedbackAdmin', 'OtherRole'],
      type: 'jwt',
    } as Partial<FastifyRequest & { auth?: { userId?: string; roles?: string[]; type?: string } }>;

    const middleware = checkRole('FeedbackAdmin');
    const result = await middleware(mockRequest as FastifyRequest, mockReply as FastifyReply);

    expect(mockReply.code).not.toHaveBeenCalled();
    expect(mockReply.send).not.toHaveBeenCalled();
    expect(result).toBeUndefined();
  });

  it('should handle empty roles array', async () => {
    mockRequest.auth = {
      userId: 'user-123',
      tenantId: 'tenant-456',
      roles: [],
      type: 'jwt',
    } as Partial<FastifyRequest & { auth?: { userId?: string; roles?: string[]; type?: string } }>;

    const middleware = checkRole('FeedbackAdmin');
    await middleware(mockRequest as FastifyRequest, mockReply as FastifyReply);

    expect(mockReply.code).toHaveBeenCalledWith(403);
    expect(mockReply.send).toHaveBeenCalledWith({
      error: 'Access denied. Required role: FeedbackAdmin',
      code: 'INSUFFICIENT_PERMISSIONS',
    });
  });

  it('should handle missing roles property', async () => {
    mockRequest.auth = {
      userId: 'user-123',
      tenantId: 'tenant-456',
      type: 'jwt',
    } as Partial<FastifyRequest & { auth?: { userId?: string; roles?: string[]; type?: string } }>;

    const middleware = checkRole('FeedbackAdmin');
    await middleware(mockRequest as FastifyRequest, mockReply as FastifyReply);

    expect(mockReply.code).toHaveBeenCalledWith(403);
    expect(mockReply.send).toHaveBeenCalledWith({
      error: 'Access denied. Required role: FeedbackAdmin',
      code: 'INSUFFICIENT_PERMISSIONS',
    });
  });

  it('should handle malformed auth object gracefully', async () => {
    mockRequest.auth = {
      userId: 'user-123',
      roles: null,
    } as Partial<FastifyRequest & { auth?: { userId?: string; roles?: string[]; type?: string } }>;

    const middleware = checkRole('FeedbackAdmin');
    await middleware(mockRequest as FastifyRequest, mockReply as FastifyReply);

    expect(mockReply.code).toHaveBeenCalledWith(403);
  });
});



