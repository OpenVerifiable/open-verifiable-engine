/* v8 ignore file */
import { Readable } from 'stream';
import type { TrustRecord } from '@ove/schemas';

export interface IStorageProvider {
  put(key: string, data: Buffer | Readable): Promise<void>;
  get(key: string): Promise<Buffer | Readable>;
}

export interface ITrustStore {
  saveRecord(record: TrustRecord): Promise<void>;
  getRecord(hash: string): Promise<TrustRecord | null>;
  findSimilarByPHash(pHash: string, threshold: number): Promise<TrustRecord[]>;
}
