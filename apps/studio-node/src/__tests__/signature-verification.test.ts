import { describe, it, expect } from 'vitest';
import { createHmac } from 'crypto';

// Import Studio's verification function (same implementation)
function verifyHookSignature(
  signingKey: string, 
  rawBody: string, 
  expectedSignature: string
): boolean {
  const hmac = createHmac('sha256', signingKey);
  hmac.update(rawBody);
  const signature = hmac.digest('hex');
  return signature === expectedSignature;
}

describe('Webhook Signature Verification', () => {
  it('should compute signature that Studio can verify (Buffer approach)', () => {
    const payload = { user: { id: '123', primaryEmail: 'test@example.com' } };
    const secret = 'test-secret';
    
    // studio-node computes signature on Buffer (NEW WAY)
    const bodyString = JSON.stringify(payload);
    const bodyBuffer = Buffer.from(bodyString, 'utf8');
    
    const hmac = createHmac('sha256', secret);
    hmac.update(bodyBuffer); // Buffer, not String
    const studioNodeSig = hmac.digest('hex');
    
    // Studio verifies using Buffer.toString()
    const rawBodyString = bodyBuffer.toString('utf8');
    const verified = verifyHookSignature(secret, rawBodyString, studioNodeSig);
    
    expect(verified).toBe(true);
  });

  it('should match signature when computed on Buffer vs Buffer.toString()', () => {
    const payload = { user: { id: '123', primaryEmail: 'test@example.com' } };
    const secret = 'test-secret';
    
    const bodyString = JSON.stringify(payload);
    const bodyBuffer = Buffer.from(bodyString, 'utf8');
    
    // Compute signature on Buffer
    const hmac1 = createHmac('sha256', secret);
    hmac1.update(bodyBuffer);
    const sig1 = hmac1.digest('hex');
    
    // Compute signature on Buffer.toString()
    const hmac2 = createHmac('sha256', secret);
    hmac2.update(bodyBuffer.toString('utf8'));
    const sig2 = hmac2.digest('hex');
    
    // They should match because Buffer.toString() produces the same string
    expect(sig1).toBe(sig2);
  });

  it('should verify signature matches what Studio expects', () => {
    const payload = { 
      user: { 
        id: 'a47a4h6ek38z', 
        primaryEmail: 'admin@originvault.io',
        name: 'System Admin'
      } 
    };
    const secret = 'test-webhook-secret-12345';
    
    // Simulate what studio-node does: Buffer approach
    const bodyString = JSON.stringify(payload);
    const bodyBuffer = Buffer.from(bodyString, 'utf8');
    
    const hmac = createHmac('sha256', secret);
    hmac.update(bodyBuffer);
    const computedSignature = hmac.digest('hex');
    
    // Simulate what Studio does: verify against rawBody.toString()
    const rawBodyString = bodyBuffer.toString('utf8');
    const verified = verifyHookSignature(secret, rawBodyString, computedSignature);
    
    expect(verified).toBe(true);
    expect(computedSignature).toMatch(/^[a-f0-9]{64}$/); // SHA256 hex format
  });

  it('should fail verification with wrong secret', () => {
    const payload = { user: { id: '123', primaryEmail: 'test@example.com' } };
    const correctSecret = 'correct-secret';
    const wrongSecret = 'wrong-secret';
    
    const bodyString = JSON.stringify(payload);
    const bodyBuffer = Buffer.from(bodyString, 'utf8');
    
    // Compute with correct secret
    const hmac = createHmac('sha256', correctSecret);
    hmac.update(bodyBuffer);
    const signature = hmac.digest('hex');
    
    // Verify with wrong secret
    const rawBodyString = bodyBuffer.toString('utf8');
    const verified = verifyHookSignature(wrongSecret, rawBodyString, signature);
    
    expect(verified).toBe(false);
  });

  it('should fail verification with wrong payload', () => {
    const payload1 = { user: { id: '123', primaryEmail: 'test@example.com' } };
    const payload2 = { user: { id: '456', primaryEmail: 'other@example.com' } };
    const secret = 'test-secret';
    
    const bodyString1 = JSON.stringify(payload1);
    const bodyBuffer1 = Buffer.from(bodyString1, 'utf8');
    
    // Compute signature for payload1
    const hmac = createHmac('sha256', secret);
    hmac.update(bodyBuffer1);
    const signature = hmac.digest('hex');
    
    // Try to verify with payload2
    const bodyString2 = JSON.stringify(payload2);
    const bodyBuffer2 = Buffer.from(bodyString2, 'utf8');
    const rawBodyString2 = bodyBuffer2.toString('utf8');
    const verified = verifyHookSignature(secret, rawBodyString2, signature);
    
    expect(verified).toBe(false);
  });
});





