// Custom hook for handling encrypted balance operations with FHE and Zama Relayer
import { useState, useEffect, useCallback } from 'react';
import { relayerService } from '../services/relayerService';
import { fheCache, createFHECacheKey, FHEPerformanceMonitor } from '../utils/fheCache';

export interface EncryptedBalanceState {
  encryptedBalance: string | null;
  decryptedBalance: bigint | null;
  isDecrypting: boolean;
  decryptionError: string | null;
  hasAccess: boolean;
}

interface PerformanceMetrics {
  averageDecryptTime: number;
  cacheHitRate: number;
  totalOperations: number;
  recentErrors: string[];
}

export function useEncryptedBalance(userAddress: `0x${string}` | undefined) {
  const [relayerReady, setRelayerReady] = useState(false);
  const [relayerError, setRelayerError] = useState<string | null>(null);

  const [balanceState, setBalanceState] = useState<EncryptedBalanceState>({
    encryptedBalance: null,
    decryptedBalance: null,
    isDecrypting: false,
    decryptionError: null,
    hasAccess: false,
  });

  const [performanceMetrics, setPerformanceMetrics] = useState<PerformanceMetrics>({
    averageDecryptTime: 0,
    cacheHitRate: 0,
    totalOperations: 0,
    recentErrors: []
  });

  // Initialize relayer service
  useEffect(() => {
    const initializeRelayer = async () => {
      try {
        setRelayerError(null);
        await relayerService.initialize();
        setRelayerReady(true);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to initialize relayer';
        setRelayerError(errorMessage);
        setRelayerReady(false);
      }
    };

    initializeRelayer();

    // Cleanup on unmount
    return () => {
      relayerService.cleanup().catch(console.error);
    };
  }, []);

  // Subscribe to performance updates
  useEffect(() => {
    const monitor = FHEPerformanceMonitor.getInstance();
    const unsubscribe = monitor.subscribe((metrics) => {
      setPerformanceMetrics({
        averageDecryptTime: metrics.averageDecryptTime,
        cacheHitRate: metrics.cache.hitRate,
        totalOperations: metrics.totalOperations,
        recentErrors: metrics.recentErrors
      });
    });

    return unsubscribe;
  }, []);

  // Reset state when user changes
  useEffect(() => {
    if (!userAddress) {
      setBalanceState({
        encryptedBalance: null,
        decryptedBalance: null,
        isDecrypting: false,
        decryptionError: null,
        hasAccess: false,
      });
    }
  }, [userAddress]);

  // Decrypt encrypted balance with caching using Zama Relayer
  const decryptBalance = useCallback(async (encryptedBalance: string, contractAddress?: string) => {
    if (!userAddress || !relayerReady) {
      setBalanceState(prev => ({
        ...prev,
        decryptionError: 'Relayer not ready or user not connected',
      }));
      return;
    }

    // Check cache first
    const cacheKey = createFHECacheKey.decrypt(encryptedBalance, userAddress);
    const cachedResult = fheCache.get<bigint>(cacheKey);

    if (cachedResult !== null) {
      setBalanceState(prev => ({
        ...prev,
        encryptedBalance,
        decryptedBalance: cachedResult,
        isDecrypting: false,
        hasAccess: true,
        decryptionError: null,
      }));
      return;
    }

    setBalanceState(prev => ({
      ...prev,
      isDecrypting: true,
      decryptionError: null,
    }));

    const startTime = Date.now();

    try {
      const result = await relayerService.decryptValue(
        encryptedBalance,
        userAddress,
        contractAddress
      );

      const duration = Date.now() - startTime;

      // Cache the result for 5 minutes
      fheCache.set(cacheKey, result.decryptedValue, 5 * 60 * 1000);

      // Record successful operation
      fheCache.recordMetric({
        operationType: 'decrypt',
        duration,
        success: true
      });

      setBalanceState(prev => ({
        ...prev,
        encryptedBalance,
        decryptedBalance: result.decryptedValue,
        isDecrypting: false,
        hasAccess: true,
      }));
    } catch (error) {
      const duration = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : 'Decryption failed';

      console.error('Failed to decrypt balance:', error);

      // Record failed operation
      fheCache.recordMetric({
        operationType: 'decrypt',
        duration,
        success: false,
        error: errorMessage
      });

      setBalanceState(prev => ({
        ...prev,
        isDecrypting: false,
        decryptionError: errorMessage,
        hasAccess: false,
      }));
    }
  }, [userAddress, relayerReady]);

  // Update encrypted balance (without decryption)
  const updateEncryptedBalance = useCallback((encryptedBalance: string) => {
    setBalanceState(prev => ({
      ...prev,
      encryptedBalance,
      decryptedBalance: null,
      decryptionError: null,
      hasAccess: false,
    }));
  }, []);

  // Clear balance state
  const clearBalance = useCallback(() => {
    setBalanceState({
      encryptedBalance: null,
      decryptedBalance: null,
      isDecrypting: false,
      decryptionError: null,
      hasAccess: false,
    });
  }, []);

  // Encrypt a value for FHE operations
  const encryptValue = useCallback(async (value: bigint | number | string) => {
    if (!userAddress || !relayerReady) {
      throw new Error('Relayer not ready or user not connected');
    }

    try {
      const result = await relayerService.encryptValue(value, userAddress);
      return result.encryptedValue;
    } catch (error) {
      console.error('Failed to encrypt value:', error);
      throw error;
    }
  }, [userAddress, relayerReady]);

  // Request balance decryption from contract
  const requestBalanceDecryption = useCallback(async (contractAddress?: string) => {
    if (!userAddress || !relayerReady) {
      throw new Error('Relayer not ready or user not connected');
    }

    try {
      const encryptedBalance = await relayerService.requestBalanceDecryption(
        userAddress,
        contractAddress
      );
      
      // Update state with the encrypted balance
      updateEncryptedBalance(encryptedBalance);
      
      return encryptedBalance;
    } catch (error) {
      console.error('Failed to request balance decryption:', error);
      throw error;
    }
  }, [userAddress, relayerReady, updateEncryptedBalance]);

  // Check if balance can be decrypted
  const canDecrypt = relayerReady && !!userAddress && !!balanceState.encryptedBalance;

  return {
    ...balanceState,
    decryptBalance,
    encryptValue,
    requestBalanceDecryption,
    updateEncryptedBalance,
    clearBalance,
    canDecrypt,
    relayerReady,
    relayerError,
    performanceMetrics,
  };
}