import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';

export type VerificationStatus = 'pending' | 'verified' | 'error' | 'offline';

interface VerificationContextType {
  isOnline: boolean;
  verificationStatus: VerificationStatus;
  lastVerified: Date | null;
  setVerificationStatus: (status: VerificationStatus) => void;
  verifyContent: (content: any) => Promise<boolean>;
  verifyContentItem: (content: any) => Promise<boolean>;
}

const VerificationContext = createContext<VerificationContextType | undefined>(undefined);

interface VerificationProviderProps {
  children: ReactNode;
}

export const VerificationProvider: React.FC<VerificationProviderProps> = ({ children }) => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>('pending');
  const [lastVerified, setLastVerified] = useState<Date | null>(null);

  // Monitor online/offline status
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setVerificationStatus('pending');
    };

    const handleOffline = () => {
      setIsOnline(false);
      setVerificationStatus('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Verify content integrity
  const verifyContent = useCallback(async (content: any): Promise<boolean> => {
    try {
      setVerificationStatus('pending');
      
      // Simulate verification delay
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // Basic content validation
      if (!content) {
        console.warn('No content provided for verification');
        setVerificationStatus('error');
        return false;
      }
      
      // Validate snapshot structure
      if (content.snapshotId && content.routes && content.schemas) {
        // Check if routes have valid schema types
        const validSchemaTypes = ['AboutPage', 'CollectionPage', 'WebPage'];
        const invalidRoutes = content.routes.filter((route: any) => 
          !validSchemaTypes.includes(route.type)
        );
        
        if (invalidRoutes.length > 0) {
          console.warn('Invalid schema types found in routes:', invalidRoutes);
          setVerificationStatus('error');
          return false;
        }
        
        // Check if schemas are properly defined
        const requiredSchemas = content.routes.map((route: any) => route.type);
        const missingSchemas = requiredSchemas.filter((type: string) => 
          !content.schemas[type]
        );
        
        if (missingSchemas.length > 0) {
          console.warn('Missing schemas for route types:', missingSchemas);
          setVerificationStatus('error');
          return false;
        }
        
        // Validate schema.org references
        const schemaRefs = Object.values(content.schemas).map((schema: any) => schema.ref);
        const invalidRefs = schemaRefs.filter((ref: string) => 
          !ref.startsWith('https://schema.org/')
        );
        
        if (invalidRefs.length > 0) {
          console.warn('Invalid schema.org references:', invalidRefs);
          setVerificationStatus('error');
          return false;
        }
      }
      
      // If we get here, verification passed
      setVerificationStatus('verified');
      setLastVerified(new Date());
      return true;
      
    } catch (error) {
      console.error('Content verification failed:', error);
      setVerificationStatus('error');
      return false;
    }
  }, []);

  // Verify individual content items (for SchemaRenderer)
  const verifyContentItem = useCallback(async (content: any): Promise<boolean> => {
    try {
      // Basic content validation for individual items
      if (!content) {
        return false;
      }
      
      // Validate schema.org structure if present
      if (content.data && typeof content.data === 'object') {
        // Check for valid schema.org structure
        if (content.data['@type'] && content.data['@context']) {
          const validTypes = ['AboutPage', 'CollectionPage', 'WebPage', 'Organization', 'Person'];
          if (!validTypes.includes(content.data['@type'])) {
            console.warn('Invalid schema.org type:', content.data['@type']);
            return false;
          }
          
          if (content.data['@context'] !== 'https://schema.org') {
            console.warn('Invalid schema.org context:', content.data['@context']);
            return false;
          }
        }
      }
      
      return true;
    } catch (error) {
      console.error('Content item verification failed:', error);
      return false;
    }
  }, []);

  const value: VerificationContextType = {
    isOnline,
    verificationStatus,
    lastVerified,
    setVerificationStatus,
    verifyContent,
    verifyContentItem,
  };

  return (
    <VerificationContext.Provider value={value}>
      {children}
    </VerificationContext.Provider>
  );
};

export const useVerification = (): VerificationContextType => {
  const context = useContext(VerificationContext);
  if (context === undefined) {
    throw new Error('useVerification must be used within a VerificationProvider');
  }
  return context;
};
