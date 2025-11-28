import { useState, useEffect } from 'react';
import { getDIDCommClient, BrowserDIDCommClient } from '../services/browser-veramo.js';

/**
 * Hook to manage browser-compatible Veramo DIDComm client
 * Following ov-public-utility-tool's proven pattern
 */
export function useDIDComm(enabled: boolean = true) {
  const [client, setClient] = useState<BrowserDIDCommClient | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      setIsReady(false);
      setClient(null);
      setError(null);
      return;
    }

    let mounted = true;

    const initializeClient = async () => {
      try {
        console.log('🔄 Initializing DIDComm client...');
        const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';
        const didcommClient = getDIDCommClient(baseUrl);
        
        // Initialize browser Veramo agent
        await didcommClient.initialize();
        
        console.log('✅ DIDComm client initialized successfully');
        
        if (mounted) {
          setClient(didcommClient);
          setIsReady(true);
          setError(null);
        }
      } catch (err) {
        console.error('❌ Failed to initialize DIDComm client:', err);
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Failed to initialize DIDComm');
          setIsReady(false);
          setClient(null);
        }
      }
    };

    if (enabled) {
    initializeClient();
    }

    return () => {
      mounted = false;
    };
  }, [enabled]);

  return { client, isReady, error };
}

