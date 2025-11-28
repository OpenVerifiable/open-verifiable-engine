import React, { createContext, ReactNode, useContext, useState, useCallback } from 'react';

interface CredentialSummaryObject { 
    id: string;
    isLoading: boolean;
    provenance?: unknown;
    manifest?: unknown;
    producer?: unknown;
    viewMoreUrl?: string;
}

interface CredentialState {
  credentials?: CredentialSummaryObject[];
}

interface ContentCredentialsContextType {
  state: CredentialState;
  credentialsEnabled: boolean;
  addCredential: (credential: CredentialSummaryObject) => void;
  setCredentialLoaded: (loadedCred: { 
    imageSrc: string; 
    manifest?: unknown; 
    producer?: unknown; 
    viewMoreUrl?: string; 
    provenance?: unknown; 
  }) => void;
  setCredentialsEnabled: (enable: boolean) => void;
}

const ContentCredentialsContext = createContext<ContentCredentialsContextType | undefined>(
  undefined,
);

interface ContentCredentialsProviderProps {
  children: ReactNode;
  initialValue?: CredentialState;
}

export const ContentCredentialsProvider: React.FC<ContentCredentialsProviderProps> = ({ 
  children, 
  initialValue 
}) => {
  const [state, setState] = useState<CredentialState>(initialValue || { credentials: [] });
  
  // Check localStorage for initial credentials enabled state
  const initialCredentialsEnabled = localStorage.getItem('credentialsEnabled') !== 'false';
  const [credentialsEnabled, setCredentialsEnabled] = useState(initialCredentialsEnabled);

  const handleSetCredentialsEnabled = useCallback((enable: boolean) => {
    localStorage.setItem('credentialsEnabled', enable.toString());
    setCredentialsEnabled(enable);
  }, []);

  const setCredentials = useCallback((newCredentials: CredentialSummaryObject[]) => {
    setState(prevState => ({ ...prevState, credentials: newCredentials }));
  }, []);

  const addCredential = useCallback((credential: CredentialSummaryObject) => {
    setState(prevState => {
      if (prevState.credentials?.findIndex(cred => cred.id === credential.id) !== -1) {
        return prevState;
      }
      const newCredentials = [...(prevState.credentials || []), credential];
      return { ...prevState, credentials: newCredentials };
    });
  }, []);

  const setCredentialLoaded = useCallback((loadedCred: { 
    imageSrc: string; 
    manifest?: unknown; 
    producer?: unknown; 
    viewMoreUrl?: string; 
    provenance?: unknown; 
  }) => {
    setState(prevState => ({
      ...prevState,
      credentials: (prevState.credentials || []).map((credential) => {
        if (credential.id === loadedCred.imageSrc) {
          return {
            ...credential,
            ...loadedCred,
            id: credential.id, // Ensure the id is not overwritten
            isLoading: false,
          };
        }
        return credential;
      })
    }));
  }, []);

  const contextValue: ContentCredentialsContextType = {
    state,
    credentialsEnabled,
    addCredential,
    setCredentialLoaded,
    setCredentialsEnabled: handleSetCredentialsEnabled,
  };

  return (
    <ContentCredentialsContext.Provider value={contextValue}>
      {children}
    </ContentCredentialsContext.Provider>
  );
};

export const useContentCredentials = () => {
  const context = useContext(ContentCredentialsContext);
  if (!context) {
    throw new Error(
      "useContentCredentials must be used within a ContentCredentialsProvider",
    );
  }
  return context;
};
