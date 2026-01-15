// @ts-nocheck
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { FastifyError, FastifyRequest, FastifyReply } from 'fastify';
import { errorHandler, type ErrorResponse } from '../errorHandler.js';

describe('Error Handler', () => {
  let mockRequest: FastifyRequest;
  let mockReply: FastifyReply;
  let mockLog: { error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    mockLog = {
      error: vi.fn(),
    };

    mockRequest = {
      log: mockLog,
    } as unknown as FastifyRequest;

    mockReply = {
      status: vi.fn().mockReturnThis(),
      send: vi.fn().mockReturnThis(),
    } as unknown as FastifyReply;
  });

  it('should format error response correctly', () => {
    const error: FastifyError = {
      message: 'Test error message',
      code: 'TEST_ERROR',
      statusCode: 400,
    } as FastifyError;

    errorHandler(error, mockRequest, mockReply);

    expect(mockReply.status).toHaveBeenCalledWith(400);
    expect(mockReply.send).toHaveBeenCalledWith({
      error: 'Test error message',
      code: 'TEST_ERROR',
      statusCode: 400,
    } as ErrorResponse);
  });

  it('should use error status code if available', () => {
    const error: FastifyError = {
      message: 'Not found',
      code: 'NOT_FOUND',
      statusCode: 404,
    } as FastifyError;

    errorHandler(error, mockRequest, mockReply);

    expect(mockReply.status).toHaveBeenCalledWith(404);
    const sentData = (mockReply.send as ReturnType<typeof vi.fn>).mock.calls[0][0] as ErrorResponse;
    expect(sentData.statusCode).toBe(404);
  });

  it('should default to 500 for unknown errors', () => {
    const error: FastifyError = {
      message: 'Unknown error',
    } as FastifyError;

    errorHandler(error, mockRequest, mockReply);

    expect(mockReply.status).toHaveBeenCalledWith(500);
    const sentData = (mockReply.send as ReturnType<typeof vi.fn>).mock.calls[0][0] as ErrorResponse;
    expect(sentData.statusCode).toBe(500);
    expect(sentData.code).toBe('INTERNAL_ERROR');
  });

  it('should extract error code', () => {
    const error: FastifyError = {
      message: 'Validation failed',
      code: 'VALIDATION_ERROR',
      statusCode: 422,
    } as FastifyError;

    errorHandler(error, mockRequest, mockReply);

    const sentData = (mockReply.send as ReturnType<typeof vi.fn>).mock.calls[0][0] as ErrorResponse;
    expect(sentData.code).toBe('VALIDATION_ERROR');
  });

  it('should default error code to INTERNAL_ERROR when missing', () => {
    const error: FastifyError = {
      message: 'Some error',
      statusCode: 500,
    } as FastifyError;

    errorHandler(error, mockRequest, mockReply);

    const sentData = (mockReply.send as ReturnType<typeof vi.fn>).mock.calls[0][0] as ErrorResponse;
    expect(sentData.code).toBe('INTERNAL_ERROR');
  });

  it('should log errors', () => {
    const error: FastifyError = {
      message: 'Test error',
      code: 'TEST_ERROR',
      statusCode: 500,
    } as FastifyError;

    errorHandler(error, mockRequest, mockReply);

    expect(mockLog.error).toHaveBeenCalledWith(error);
  });

  it('should handle errors with empty message', () => {
    const error: FastifyError = {
      message: '',
      code: 'EMPTY_ERROR',
      statusCode: 400,
    } as FastifyError;

    errorHandler(error, mockRequest, mockReply);

    const sentData = (mockReply.send as ReturnType<typeof vi.fn>).mock.calls[0][0] as ErrorResponse;
    expect(sentData.error).toBe('Internal Server Error');
  });

  it('should handle errors with undefined message', () => {
    const error: FastifyError = {
      code: 'UNDEFINED_ERROR',
      statusCode: 400,
    } as FastifyError;

    errorHandler(error, mockRequest, mockReply);

    const sentData = (mockReply.send as ReturnType<typeof vi.fn>).mock.calls[0][0] as ErrorResponse;
    expect(sentData.error).toBe('Internal Server Error');
  });

  it('should handle FastifyError with all properties', () => {
    const error: FastifyError = {
      message: 'Complete error',
      code: 'COMPLETE_ERROR',
      statusCode: 503,
      name: 'FastifyError',
    } as FastifyError;

    errorHandler(error, mockRequest, mockReply);

    expect(mockReply.status).toHaveBeenCalledWith(503);
    const sentData = (mockReply.send as ReturnType<typeof vi.fn>).mock.calls[0][0] as ErrorResponse;
    expect(sentData).toEqual({
      error: 'Complete error',
      code: 'COMPLETE_ERROR',
      statusCode: 503,
    });
  });

  it('should handle generic Error types', () => {
    const error = new Error('Generic error') as FastifyError;
    error.statusCode = 500;

    errorHandler(error, mockRequest, mockReply);

    expect(mockReply.status).toHaveBeenCalledWith(500);
    const sentData = (mockReply.send as ReturnType<typeof vi.fn>).mock.calls[0][0] as ErrorResponse;
    expect(sentData.error).toBe('Generic error');
    expect(sentData.code).toBe('INTERNAL_ERROR');
  });

  it('should preserve error messages', () => {
    const error: FastifyError = {
      message: 'Detailed error message with context',
      code: 'DETAILED_ERROR',
      statusCode: 400,
    } as FastifyError;

    errorHandler(error, mockRequest, mockReply);

    const sentData = (mockReply.send as ReturnType<typeof vi.fn>).mock.calls[0][0] as ErrorResponse;
    expect(sentData.error).toBe('Detailed error message with context');
  });

  it('should handle status code 0 as invalid and default to 500', () => {
    const error: FastifyError = {
      message: 'Invalid status code',
      code: 'INVALID_STATUS',
      statusCode: 0,
    } as FastifyError;

    errorHandler(error, mockRequest, mockReply);

    // Since 0 is falsy, || 500 will use 500
    expect(mockReply.status).toHaveBeenCalledWith(500);
    const sentData = (mockReply.send as ReturnType<typeof vi.fn>).mock.calls[0][0] as ErrorResponse;
    expect(sentData.statusCode).toBe(500);
  });

  it('should ensure status code is always set in response', () => {
    const error: FastifyError = {
      message: 'Test',
      code: 'TEST',
    } as FastifyError;

    errorHandler(error, mockRequest, mockReply);

    const sentData = (mockReply.send as ReturnType<typeof vi.fn>).mock.calls[0][0] as ErrorResponse;
    expect(sentData.statusCode).toBeDefined();
    expect(sentData.statusCode).toBe(500);
  });
});

