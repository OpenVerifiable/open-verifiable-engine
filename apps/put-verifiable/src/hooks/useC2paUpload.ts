/**
 * Client-side C2PA manifest reading hook
 * Reads manifests in the browser before upload using @contentauth/c2pa-web
 */

import { createC2pa } from '@contentauth/c2pa-web';
import { useState, useEffect, useRef } from 'react';

export interface C2paUploadData {
  hasManifest: boolean;
  c2paHash?: string;
  signer?: string;
  manifest?: any;
  provenance?: any;
  isLoading: boolean;
}

// Initialize C2PA SDK singleton
let c2paInstance: Awaited<ReturnType<typeof createC2pa>> | null = null;
let c2paInitPromise: Promise<typeof c2paInstance> | null = null;

const getC2pa = async () => {
  if (c2paInstance) return c2paInstance;
  if (c2paInitPromise) return c2paInitPromise;
  
  c2paInitPromise = (async () => {
    try {
      // Use CDN for WASM binary (better performance)
      const wasmSrc = `https://cdn.jsdelivr.net/npm/@contentauth/c2pa-web@0.5.1/dist/resources/c2pa_bg.wasm`;
      c2paInstance = await createC2pa({ wasmSrc });
      return c2paInstance;
    } catch (error) {
      console.error('Failed to initialize C2PA SDK:', error);
      c2paInitPromise = null;
      throw error;
    }
  })();
  
  return c2paInitPromise;
};

export function useC2paUpload(file: File | null): C2paUploadData {
  const [provenance, setProvenance] = useState<any>(undefined);
  const [isLoading, setIsLoading] = useState(false);
  const readerRef = useRef<any>(null);

  useEffect(() => {
    let cancelled = false;

    const readManifest = async () => {
      if (!file) {
        setProvenance(undefined);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setProvenance(undefined);

      try {
        const c2pa = await getC2pa();
        if (cancelled) return;

        // Free previous reader if exists
        if (readerRef.current) {
          await readerRef.current.free().catch(() => {});
          readerRef.current = null;
        }

        // Create reader from blob
        const reader = await c2pa.reader.fromBlob(file.type, file);
        if (cancelled) {
          await reader.free().catch(() => {});
          return;
        }

        readerRef.current = reader;

        // Get manifest store
        const manifestStore = reader ? await reader.manifestStore() : null;
        if (cancelled) {
          await reader.free().catch(() => {});
          return;
        }

        setProvenance({
          manifestStore,
          error: null,
          validationStatus: manifestStore?.validationStatus,
          validationResults: manifestStore?.validationResults,
        });
      } catch (error: any) {
        if (cancelled) return;
        
        // Handle unsupported types gracefully
        if (error?.message?.includes('UnsupportedType') || 
            error?.message?.includes('unsupported') ||
            error?.name === 'UnsupportedType') {
          console.warn(`⚠️ C2PA: Format ${file.type} may not be supported by the library yet`);
          setProvenance({ error, manifestStore: null });
        } else {
          console.error('Failed to read C2PA manifest:', error);
          setProvenance({ error, manifestStore: null });
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    readManifest();

    return () => {
      cancelled = true;
      // Cleanup reader on unmount or file change
      if (readerRef.current) {
        readerRef.current.free().catch(() => {});
        readerRef.current = null;
      }
    };
  }, [file]);

  // Extract active manifest from manifest store
  // The manifestStore has structure: { activeManifest: "label", manifests: { "label": {...} } }
  const manifestStore = provenance?.manifestStore;
  const activeManifestLabel = manifestStore?.activeManifest || manifestStore?.active_manifest;
  const manifest = activeManifestLabel && manifestStore?.manifests
    ? manifestStore.manifests[activeManifestLabel]
    : null;
  
  // Debug logging
  if (manifestStore && !manifest) {
    console.log('🔍 C2PA Debug:', {
      hasManifestStore: !!manifestStore,
      activeManifestLabel,
      hasManifests: !!manifestStore.manifests,
      manifestKeys: manifestStore.manifests ? Object.keys(manifestStore.manifests) : [],
      manifestStoreKeys: Object.keys(manifestStore || {})
    });
  }
  
  // Extract hash from C2PA manifest
  let c2paHash: string | undefined;
  try {
    // Handle both array and object formats for assertions
    const assertions = manifest?.assertions;
    const assertionsArray = Array.isArray(assertions) 
      ? assertions 
      : assertions?.data && Array.isArray(assertions.data)
        ? assertions.data
        : [];
    
    if (assertionsArray.length > 0) {
      const hashAssertion = assertionsArray.find((a: any) => 
        a?.label === 'c2pa.hash.data' || a?.label === 'c2pa.hash.bmff.v3'
      );
      
      // Try different hash locations
      c2paHash = hashAssertion?.data?.metadata?.hash 
        || hashAssertion?.data?.hash
        || hashAssertion?.hash;
    }
  } catch (error) {
    console.warn('Failed to extract C2PA hash:', error);
  }

  // Extract signer info
  const signer = (manifest?.signatureInfo?.issuer 
    || manifest?.signature_info?.issuer) as string | undefined;

  return {
    hasManifest: !!manifest,
    c2paHash,
    signer,
    manifest,
    provenance,
    isLoading
  };
}

