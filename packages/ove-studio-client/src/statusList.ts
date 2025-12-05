export interface StatusList2021Credential {
  id: string;
  type: string[];
  issuer?: string;
  credentialSubject: {
    type?: string;
    encodedList: string; // base64
  };
}

export function decodeBase64ToBitArray(encoded: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(encoded, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function isIndexSet(bits: Uint8Array, index: number): boolean {
  if (index < 0) return false;
  const byteIndex = Math.floor(index / 8);
  const bitIndex = index % 8;
  if (byteIndex >= bits.length) return false;
  const mask = 1 << (7 - bitIndex);
  return (bits[byteIndex] & mask) !== 0;
}


