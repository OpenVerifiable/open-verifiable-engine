import {
  CheqdStudioClient,
  type AnchorProofOptions,
  type AnchorProofResult,
  type StudioConfig,
} from '@ove/studio-client';

export interface CheqdAnchorOptions {
  assetHash: string;
  issuerDid: string;
  type?: AnchorProofOptions['type'];
  network?: string;
}

export class CheqdAnchorService {
  private client: CheqdStudioClient;

  constructor(config: StudioConfig) {
    this.client = new CheqdStudioClient(config);
  }

  async anchor(options: CheqdAnchorOptions): Promise<AnchorProofResult> {
    return this.client.anchorProof({
      type: options.type ?? 'c2pa',
      assetHash: options.assetHash,
      issuerDid: options.issuerDid,
      network: options.network,
    });
  }
}









