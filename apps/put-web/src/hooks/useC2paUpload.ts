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
  manifest?: Record<string, unknown>;
  provenance?: Record<string, unknown>;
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
  const [provenance, setProvenance] = useState<Record<string, unknown> | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(false);
  const readerRef = useRef<unknown>(null);

  useEffect(() => {
    let cancelled = false;

    const readManifest = async () => {
      if (!file) {
        console.log('📄 [C2PA] No file provided, resetting state');
        setProvenance(undefined);
        setIsLoading(false);
        return;
      }

      console.log(`📄 [C2PA] Starting manifest read for file: ${file.name} (${file.type}, ${(file.size / 1024).toFixed(2)}KB)`);
      setIsLoading(true);
      setProvenance(undefined);

      try {
        const c2pa = await getC2pa();
        if (cancelled) return;

        // Free previous reader if exists
        if (readerRef.current) {
          console.log(`📄 [C2PA] Freeing previous reader`);
          await readerRef.current.free().catch(() => {});
          readerRef.current = null;
        }

        console.log(`📄 [C2PA] Creating reader from blob for type: ${file.type}, size: ${(file.size / 1024).toFixed(2)}KB`);
        console.log(`📄 [C2PA] C2PA instance ready: ${!!c2pa}, has reader: ${!!c2pa.reader}, has fromBlob: ${typeof c2pa.reader?.fromBlob === 'function'}`);
        
        // Create reader from blob with timeout
        const readerStartTime = Date.now();
        
        // Add timeout wrapper for fromBlob call (30 seconds max)
        console.log(`📄 [C2PA] Calling c2pa.reader.fromBlob()...`);
        const fromBlobPromise = c2pa.reader.fromBlob(file.type, file);
        let readerTimeoutId: ReturnType<typeof setTimeout> | null = null;
        const readerTimeoutPromise = new Promise<never>((_, reject) => {
          readerTimeoutId = setTimeout(() => {
            reject(new Error('Reader creation timeout after 30 seconds'));
          }, 30000);
        });
        
        let reader;
        try {
          reader = await Promise.race([fromBlobPromise, readerTimeoutPromise]);
          // Clear timeout if promise resolved
          if (readerTimeoutId) clearTimeout(readerTimeoutId);
          const readerTime = Date.now() - readerStartTime;
          console.log(`📄 [C2PA] Reader created in ${readerTime}ms`);
        } catch (readerError: unknown) {
          // Clear timeout
          if (readerTimeoutId) clearTimeout(readerTimeoutId);
          if (readerError.message?.includes('timeout')) {
            console.error(`⏱️ [C2PA] Reader creation timed out after 30 seconds`);
            throw new Error(`C2PA reader creation timed out. The file may be corrupted or the format may not be fully supported.`);
          }
          console.error(`❌ [C2PA] Error creating reader:`, readerError);
          throw readerError;
        }
        
        if (cancelled) {
          console.log(`📄 [C2PA] Operation cancelled after reader creation`);
          await reader.free().catch(() => {});
          return;
        }

        readerRef.current = reader;
        console.log(`📄 [C2PA] Reader stored in ref. Reader type: ${typeof reader}, has manifestStore: ${typeof reader.manifestStore === 'function'}`);

        // Get manifest store with timeout
        console.log(`📄 [C2PA] Fetching manifest store...`);
        const manifestStoreStartTime = Date.now();
        
        // Verify reader has manifestStore method
        if (typeof reader.manifestStore !== 'function') {
          throw new Error('Reader does not have manifestStore method. Reader object: ' + JSON.stringify(Object.keys(reader || {})));
        }
        
        // Add timeout wrapper for manifestStore call (30 seconds max)
        const manifestStorePromise = reader.manifestStore();
        let timeoutId: ReturnType<typeof setTimeout> | null = null;
        const timeoutPromise = new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => {
            reject(new Error('Manifest store fetch timeout after 30 seconds'));
          }, 30000);
        });
        
        let manifestStore;
        try {
          manifestStore = await Promise.race([manifestStorePromise, timeoutPromise]);
          // Clear timeout if promise resolved
          if (timeoutId) clearTimeout(timeoutId);
          const manifestStoreTime = Date.now() - manifestStoreStartTime;
          console.log(`📄 [C2PA] Manifest store fetched in ${manifestStoreTime}ms`);
        } catch (timeoutError: unknown) {
          // Clear timeout
          if (timeoutId) clearTimeout(timeoutId);
          if (timeoutError.message?.includes('timeout')) {
            console.error(`⏱️ [C2PA] Manifest store fetch timed out after 30 seconds`);
            throw new Error(`C2PA manifest reading timed out. The file may be corrupted or the format may not be fully supported.`);
          }
          console.error(`❌ [C2PA] Error fetching manifest store:`, timeoutError);
          throw timeoutError;
        }
        
        if (cancelled) {
          console.log(`📄 [C2PA] Operation cancelled after manifest store fetch`);
          await reader.free().catch(() => {});
          return;
        }

        const hasManifestStore = !!manifestStore;
        const activeManifestLabel = manifestStore?.activeManifest || manifestStore?.active_manifest;
        const hasActiveManifest = !!activeManifestLabel;
        const manifestKeys = manifestStore?.manifests ? Object.keys(manifestStore.manifests) : [];

        console.log(`📄 [C2PA] Manifest store retrieved:`, {
          hasManifestStore,
          activeManifestLabel,
          hasActiveManifest,
          manifestKeys,
          manifestCount: manifestKeys.length
        });

        setProvenance({
          manifestStore,
          error: null,
          validationStatus: manifestStore?.validationStatus,
          validationResults: manifestStore?.validationResults,
        });
      } catch (error: unknown) {
        if (cancelled) {
          console.log(`📄 [C2PA] Operation was cancelled, skipping error handling`);
          return;
        }
        
        console.error('❌ [C2PA] Error during manifest read:', {
          error: error?.message || error,
          errorName: error?.name,
          errorStack: error?.stack,
          fileType: file?.type,
          fileName: file?.name
        });
        
        // Handle unsupported types gracefully
        if (error?.message?.includes('UnsupportedType') || 
            error?.message?.includes('unsupported') ||
            error?.name === 'UnsupportedType') {
          console.warn(`⚠️ [C2PA] Format ${file.type} may not be supported by the library yet`);
          setProvenance({ error, manifestStore: null });
        } else if (error?.message?.includes('timeout')) {
          console.error(`⏱️ [C2PA] Timeout error - setting provenance with error state`);
          setProvenance({ error, manifestStore: null });
        } else {
          console.error('❌ [C2PA] Failed to read C2PA manifest:', error);
          setProvenance({ error, manifestStore: null });
        }
      } finally {
        if (!cancelled) {
          console.log(`📄 [C2PA] Finally block: Setting isLoading to false`);
          setIsLoading(false);
        } else {
          console.log(`📄 [C2PA] Finally block: Operation was cancelled, not updating isLoading`);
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
  
  // Log manifest extraction result
  if (provenance !== undefined) {
    const hasManifest = !!manifest;
    console.log(`📄 [C2PA] Manifest extraction:`, {
      hasProvenance: true,
      hasManifestStore: !!manifestStore,
      activeManifestLabel,
      hasManifest,
      manifestKeys: manifestStore?.manifests ? Object.keys(manifestStore.manifests) : [],
      isLoading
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
      const hashAssertion = assertionsArray.find((a: Record<string, unknown>) => 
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

  const hasManifest = !!manifest;
  const result = {
    hasManifest,
    c2paHash,
    signer,
    manifest,
    provenance,
    isLoading
  };

  // Log final state when it changes
  if (provenance !== undefined && !isLoading) {
    console.log(`📄 [C2PA] Final state:`, {
      hasManifest,
      hasProvenance: true,
      isLoading: false,
      hasHash: !!c2paHash,
      hasSigner: !!signer
    });
  }

  return result;
}

