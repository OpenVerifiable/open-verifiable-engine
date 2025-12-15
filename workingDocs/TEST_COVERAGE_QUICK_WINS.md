# Test Coverage Quick Wins

**Date**: 2025-01-27  
**Focus**: High-impact, low-effort test improvements

---

## 🎯 Top 5 Quick Wins (Highest ROI)

### 1. Validation Middleware Tests ⚡
**File**: `apps/server-cloud/src/middleware/validation.ts`  
**Effort**: 1-2 hours  
**Impact**: HIGH (Security critical)  
**Why**: Prevents malicious uploads, validates MIME types and file sizes

**Tests to Add**:
- ✅ Validate allowed MIME types
- ✅ Reject unsupported MIME types  
- ✅ Validate file size within limit
- ✅ Reject files exceeding limit
- ✅ Boundary conditions (exactly at limit)

---

### 2. Error Handler Tests ⚡
**File**: `apps/server-cloud/src/middleware/errorHandler.ts`  
**Effort**: 1 hour  
**Impact**: MEDIUM (Important for debugging)  
**Why**: Central error handling, formats responses consistently

**Tests to Add**:
- ✅ Format error response correctly
- ✅ Use error status code if available
- ✅ Default to 500 for unknown errors
- ✅ Extract error code
- ✅ Log errors

---

### 3. Access Credential Builder Tests 🔥
**File**: `packages/ove-vc/src/access-credential-builder.ts`  
**Effort**: 2-3 hours  
**Impact**: CRITICAL (Epic 2/3 functionality)  
**Why**: Core access control, currently 0% coverage

**Tests to Add**:
- ✅ Create credential with all fields
- ✅ Generate unique credential IDs
- ✅ Handle expiration dates
- ✅ Validate all role types
- ✅ Validate all capability types
- ✅ Create pending signature proof

---

### 4. KMS Key Utils Tests 🔐
**File**: `apps/server-cloud/src/utils/kms-key.ts`  
**Effort**: 2 hours  
**Impact**: HIGH (Security critical)  
**Why**: Manages encryption keys, handles persistence

**Tests to Add**:
- ✅ Generate 32-byte hex key
- ✅ Read existing key from disk
- ✅ Generate and persist new key if missing
- ✅ Use environment variable if set
- ✅ Validate key format (64 hex chars)
- ✅ Set correct file permissions (0o600)

---

### 5. Rate Limiter Tests 🛡️
**File**: `apps/server-cloud/src/middleware/rate-limiter.ts`  
**Effort**: 2-3 hours  
**Impact**: CRITICAL (Security, DoS prevention)  
**Why**: Prevents abuse, implements velocity checks

**Tests to Add**:
- ✅ Allow requests within limit
- ✅ Block requests exceeding limit
- ✅ Reset window after expiration
- ✅ Set rate limit headers
- ✅ Return 429 when limit exceeded
- ✅ Flag high velocity (>80% of limit)

---

## 📊 Impact Summary

| Test Suite | Effort | Impact | Priority |
|------------|--------|--------|----------|
| Validation Middleware | 1-2h | HIGH | 🔥 |
| Error Handler | 1h | MEDIUM | ⚡ |
| Access Credential Builder | 2-3h | CRITICAL | 🔥 |
| KMS Key Utils | 2h | HIGH | 🔐 |
| Rate Limiter | 2-3h | CRITICAL | 🛡️ |
| **Total** | **8-11h** | **HIGH** | **🔥** |

---

## 🚀 Implementation Order

1. **Start with Validation Middleware** (1-2h)
   - Quickest win
   - Security critical
   - Straightforward tests

2. **Then Error Handler** (1h)
   - Very quick
   - Improves debugging
   - Simple to test

3. **Access Credential Builder** (2-3h)
   - Critical functionality
   - High business value
   - Pure functions, easy to test

4. **KMS Key Utils** (2h)
   - Security critical
   - File I/O mocking needed
   - Important for key management

5. **Rate Limiter** (2-3h)
   - Security critical
   - More complex state management
   - High impact

---

## 💡 Test Template

```typescript
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { functionToTest } from './module';

describe('ModuleName', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should handle success case', () => {
    // Arrange
    const input = { /* test data */ };
    
    // Act
    const result = functionToTest(input);
    
    // Assert
    expect(result).toMatchObject({ /* expected */ });
  });

  it('should handle error case', () => {
    // Arrange
    const invalidInput = { /* invalid data */ };
    
    // Act & Assert
    expect(() => functionToTest(invalidInput)).toThrow('Error message');
  });
});
```

---

## ✅ Success Criteria

After implementing these 5 quick wins:
- ✅ All security-critical paths tested
- ✅ All error handling paths tested
- ✅ ~15-20 new test cases
- ✅ ~8-11 hours of focused effort
- ✅ Significant coverage improvement in server-cloud
- ✅ Critical credential functionality tested

---

**Next Steps**: Start with Validation Middleware (highest ROI, quickest win)




