import React, { createContext, useContext, useState, ReactNode } from 'react';

interface HeaderContextType {
  isHeaderVisible: boolean;
  toggleHeader: () => void;
  showHeader: () => void;
  hideHeader: () => void;
}

const HeaderContext = createContext<HeaderContextType | undefined>(undefined);

interface HeaderContextProviderProps {
  children: ReactNode;
}

export const HeaderContextProvider: React.FC<HeaderContextProviderProps> = ({ children }) => {
  const [isHeaderVisible, setIsHeaderVisible] = useState(false); // Start hidden by default

  const toggleHeader = () => {
    setIsHeaderVisible(prev => !prev);
  };

  const showHeader = () => {
    setIsHeaderVisible(true);
  };

  const hideHeader = () => {
    setIsHeaderVisible(false);
  };

  const value: HeaderContextType = {
    isHeaderVisible,
    toggleHeader,
    showHeader,
    hideHeader,
  };

  return (
    <HeaderContext.Provider value={value}>
      {children}
    </HeaderContext.Provider>
  );
};

export const useHeader = (): HeaderContextType => {
  const context = useContext(HeaderContext);
  if (context === undefined) {
    throw new Error('useHeader must be used within a HeaderContextProvider');
  }
  return context;
};
