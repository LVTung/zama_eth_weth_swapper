// FHE Provider for managing FHE instance and operations
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { createFHEInstance, FHEError } from '../utils/fhe';
import type { FhevmInstance } from '@zama-fhe/relayer-sdk/bundle';

// FHE Context type
interface FHEContextType {
  fheInstance: FhevmInstance | null;
  isLoading: boolean;
  error: string | null;
  isReady: boolean;
  reinitialize: () => Promise<void>;
}

// Create FHE Context
const FHEContext = createContext<FHEContextType | undefined>(undefined);

// FHE Provider Props
interface FHEProviderProps {
  children: ReactNode;
}

// FHE Provider Component
export function FHEProvider({ children }: FHEProviderProps) {
  const [fheInstance, setFheInstance] = useState<FhevmInstance | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Initialize FHE instance
  const initializeFHE = async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      const instance = await createFHEInstance();
      setFheInstance(instance);
    } catch (err) {
      const errorMessage = err instanceof FHEError 
        ? err.message 
        : 'Failed to initialize FHE';
      setError(errorMessage);
      console.error('FHE initialization error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Reinitialize FHE instance
  const reinitialize = async () => {
    await initializeFHE();
  };

  // Initialize on mount
  useEffect(() => {
    initializeFHE();
  }, []);

  // Check if FHE is ready
  const isReady = fheInstance !== null && !isLoading && error === null;

  const contextValue: FHEContextType = {
    fheInstance,
    isLoading,
    error,
    isReady,
    reinitialize,
  };

  return (
    <FHEContext.Provider value={contextValue}>
      {children}
    </FHEContext.Provider>
  );
}

// Custom hook to use FHE context
export function useFHE(): FHEContextType {
  const context = useContext(FHEContext);
  
  if (context === undefined) {
    throw new Error('useFHE must be used within a FHEProvider');
  }
  
  return context;
}

// Hook for FHE operations with error handling
export function useFHEOperations() {
  const { fheInstance, isReady, error } = useFHE();

  const encryptValue = async (value: number | bigint, contractAddress: string, userAddress: string): Promise<string> => {
    if (!fheInstance || !isReady) {
      throw new FHEError('FHE instance not ready');
    }

    try {
      const encryptedInput = fheInstance.createEncryptedInput(contractAddress, userAddress);
      const encrypted = await encryptedInput.add64(BigInt(value)).encrypt();
      return encrypted.toString();
    } catch (err) {
      throw new FHEError('Failed to encrypt value', err);
    }
  };

  const decryptValue = async (
    encryptedValue: string,
    contractAddress: string,
    userAddress: string
  ): Promise<bigint> => {
    if (!fheInstance || !isReady) {
      throw new FHEError('FHE instance not ready');
    }

    try {
      // Placeholder implementation - needs proper FHE decryption
      console.log('FHE decryption requested:', { encryptedValue, contractAddress, userAddress });
      return BigInt(0);
    } catch (err) {
      throw new FHEError('Failed to decrypt value', err);
    }
  };

  const getPublicKey = (): string => {
    if (!fheInstance || !isReady) {
      throw new FHEError('FHE instance not ready');
    }

    try {
      const publicKeyData = fheInstance.getPublicKey();
      return publicKeyData ? publicKeyData.publicKeyId : '';
    } catch (err) {
      throw new FHEError('Failed to get public key', err);
    }
  };

  return {
    encryptValue,
    decryptValue,
    getPublicKey,
    isReady,
    error,
  };
}