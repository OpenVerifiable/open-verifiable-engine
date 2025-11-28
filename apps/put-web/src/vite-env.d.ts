/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_USE_DIDCOMM?: string;
  readonly VITE_LOGTO_ENDPOINT?: string;
  readonly VITE_LOGTO_APP_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface CredentialRequestOptions {
  digital?: {
    requests: Array<{
      protocol: string;
      data: any;
    }>;
  };
}

interface CredentialCreationOptions {
  digital?: {
    requests: Array<{
      protocol: string;
      data: any;
    }>;
  };
}

interface DigitalCredential extends Credential {
  protocol: string;
  data: any;
}

declare var DigitalCredential: {
  prototype: DigitalCredential;
  new(): DigitalCredential;
  userAgentAllowsProtocol(protocol: string): boolean;
};

interface Window {
  DigitalCredential?: typeof DigitalCredential;
}










