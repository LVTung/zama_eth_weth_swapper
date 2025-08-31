import { useState, useEffect, useCallback } from 'react';
import { type PublicClient, type WalletClient } from 'viem';
import { 
  fetchBalances, 
  parseAmount, 
  validateFHETransaction,
  type FHEBalanceData,
  type FHEBalanceValidation
} from '../services/balanceService';
import { executeSwap, trackTransactionStatus, getSwapErrorMessage } from '../services/swapService';
import type { TransactionStatus, SwapValidationError } from '../types/swap';
import { useFHE } from '../providers/FHEProvider';

export interface UseSwapReturn {
  ethBalance: string;
  wethBalance: string;
  encryptedWethBalance: string | null;
  isSwapping: boolean;
  swapEthToWeth: (amount: string) => Promise<boolean>;
  swapWethToEth: (amount: string) => Promise<boolean>;
  refreshBalances: () => Promise<void>;
  error: string | null;
  transactionStatus: TransactionStatus;
  validateBalance: (amount: string, tokenType: 'eth' | 'weth') => Promise<boolean>;
  validationErrors: SwapValidationError;
  isLoadingBalances: boolean;
  fheAvailable: boolean;
  wethDecryptionError?: string;
}

/**
 * Custom hook for managing ETH/WETH swap operations
 * @param publicClient - Public client for blockchain interactions
 * @param walletClient - Wallet client for transaction signing
 * @param walletAddress - Connected wallet address
 * @returns Object containing swap state and methods
 */
export const useSwap = (
  publicClient: PublicClient | null,
  walletClient: WalletClient | null,
  walletAddress: string | null
): UseSwapReturn => {
  // FHE context
  const { fheInstance, isReady: fheReady } = useFHE();
  // FHE operations context (available for future use)
  // const { isReady: fheOperationsReady } = useFHEOperations();

  // Balance state with FHE support
  const [balanceData, setBalanceData] = useState<FHEBalanceData>({
    eth: BigInt(0),
    weth: BigInt(0),
    wethEncrypted: null,
    fheAvailable: false,
    formatted: { eth: '0', weth: '0' }
  });
  const [isLoadingBalances, setIsLoadingBalances] = useState(false);

  // Transaction state
  const [isSwapping, setIsSwapping] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<TransactionStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<SwapValidationError>({});

  /**
   * Refresh both ETH and WETH balances with FHE support
   * Requirements: 3.2, 2.1 - FHE-enabled balance fetching
   */
  const refreshBalances = useCallback(async () => {
    if (!walletAddress || !publicClient || !fheReady || !fheInstance || !walletClient) {
      setBalanceData({
        eth: BigInt(0),
        weth: BigInt(0),
        wethEncrypted: null,
        fheAvailable: false,
        formatted: { eth: '0', weth: '0' }
      });
      return;
    }

    setIsLoadingBalances(true);
    setError(null);

    try {
      // Use FHE-enabled balance fetching
      const balances = await fetchBalances(
        walletAddress as `0x${string}`, 
        fheInstance,
        publicClient,
        walletClient
      );
      setBalanceData(balances);
    } catch (error) {
      console.error('Error refreshing balances:', error);
      setError('Failed to fetch balances. Please try again.');
      // Fallback to empty state when balance fetch fails
      setBalanceData({
        eth: BigInt(0),
        weth: BigInt(0),
        wethEncrypted: null,
        fheAvailable: false,
        formatted: { eth: '0', weth: '0' }
      });
    } finally {
      setIsLoadingBalances(false);
    }
  }, [walletAddress, publicClient, fheInstance, fheReady]);

  /**
   * Validate balance for swap operations with FHE support
   * Requirements: 3.3, 2.1, 2.2 - FHE-enabled balance validation
   */
  const validateBalance = useCallback(async (amount: string, tokenType: 'eth' | 'weth'): Promise<boolean> => {
    const parsedAmount = parseAmount(amount);
    if (!parsedAmount || parsedAmount <= 0n) {
      setValidationErrors(prev => ({
        ...prev,
        [tokenType]: 'Please enter a valid amount greater than 0'
      }));
      return false;
    }

    // For ETH swaps, account for gas fees
    const requiredAmount = tokenType === 'eth' 
      ? parsedAmount + BigInt('1000000000000000') // Add 0.001 ETH buffer for gas
      : parsedAmount;

    try {
      // Use FHE-enabled validation
      const validation: FHEBalanceValidation = await validateFHETransaction(
        balanceData,
        requiredAmount,
        tokenType.toUpperCase() as 'ETH' | 'WETH',
        fheReady ? fheInstance : null
      );

      if (!validation.isValid) {
        setValidationErrors(prev => ({
          ...prev,
          [tokenType]: validation.error || 'Insufficient balance'
        }));
        return false;
      }

      // Handle encrypted balance case
      if (validation.requiresDecryption && tokenType === 'weth') {
        setValidationErrors(prev => ({
          ...prev,
          [tokenType]: 'Balance is encrypted. Transaction will proceed with on-chain validation.'
        }));
        // Still allow the transaction to proceed
        return validation.canProceed;
      }

      // Clear validation error if valid
      setValidationErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[tokenType];
        return newErrors;
      });
      
      return true;
    } catch (error) {
      console.error('Balance validation error:', error);
      setValidationErrors(prev => ({
        ...prev,
        [tokenType]: 'Balance validation failed. Please try again.'
      }));
      return false;
    }
  }, [balanceData, fheInstance, fheReady]);

  /**
   * Execute ETH to WETH swap with FHE support
   * Requirements: 3.3, 2.1, 2.2 - FHE-enabled ETH to WETH conversion
   */
  const swapEthToWeth = useCallback(async (amount: string): Promise<boolean> => {
    if (!publicClient || !walletClient || !walletAddress || !fheInstance) {
      setError('Wallet not connected. Please connect your wallet first.');
      return false;
    }

    // Validate balance before proceeding (now async)
    const isValid = await validateBalance(amount, 'eth');
    if (!isValid) {
      return false;
    }

    setIsSwapping(true);
    setTransactionStatus('pending');
    setError(null);

    try {
      // Execute swap with FHE context
      const result = await executeSwap(
        amount,
        'eth-to-weth',
        walletAddress as `0x${string}`,
        walletClient,
        publicClient,
        fheInstance
      );

      if (!result.success) {
        throw new Error(result.error || 'Swap failed');
      }

      if (result.txHash) {
        // Track transaction status
        const finalStatus = await trackTransactionStatus(
          result.txHash,
          publicClient,
          (status) => setTransactionStatus(status)
        );

        if (finalStatus === 'confirmed') {
          // Update balances after successful swap
          await refreshBalances();
          setTransactionStatus('success');
          return true;
        } else {
          throw new Error('Transaction failed or was reverted');
        }
      } else {
        throw new Error('No transaction hash received');
      }
    } catch (error: any) {
      console.error('ETH to WETH swap failed:', error);
      const errorMessage = getSwapErrorMessage(error, 'eth-to-weth');
      setError(errorMessage);
      setTransactionStatus('error');
      return false;
    } finally {
      setIsSwapping(false);
    }
  }, [publicClient, walletClient, walletAddress, validateBalance, refreshBalances, fheInstance, fheReady]);

  /**
   * Execute WETH to ETH swap with FHE support
   * Requirements: 3.3, 2.1, 2.2 - FHE-enabled WETH to ETH conversion
   */
  const swapWethToEth = useCallback(async (amount: string): Promise<boolean> => {
    if (!publicClient || !walletClient || !walletAddress || !fheInstance) {
      setError('Wallet not connected. Please connect your wallet first.');
      return false;
    }

    // Validate balance before proceeding (now async)
    const isValid = await validateBalance(amount, 'weth');
    if (!isValid) {
      return false;
    }

    setIsSwapping(true);
    setTransactionStatus('pending');
    setError(null);

    try {
      // Execute swap with FHE context
      const result = await executeSwap(
        amount,
        'weth-to-eth',
        walletAddress as `0x${string}`,
        walletClient,
        publicClient,
        fheInstance
      );

      if (!result.success) {
        throw new Error(result.error || 'Swap failed');
      }

      if (result.txHash) {
        // Track transaction status
        const finalStatus = await trackTransactionStatus(
          result.txHash,
          publicClient,
          (status) => setTransactionStatus(status)
        );

        if (finalStatus === 'confirmed') {
          // Update balances after successful swap
          await refreshBalances();
          setTransactionStatus('success');
          return true;
        } else {
          throw new Error('Transaction failed or was reverted');
        }
      } else {
        throw new Error('No transaction hash received');
      }
    } catch (error: any) {
      console.error('WETH to ETH swap failed:', error);
      const errorMessage = getSwapErrorMessage(error, 'weth-to-eth');
      setError(errorMessage);
      setTransactionStatus('error');
      return false;
    } finally {
      setIsSwapping(false);
    }
  }, [publicClient, walletClient, walletAddress, validateBalance, refreshBalances, fheInstance, fheReady]);

  // Auto-refresh balances when wallet connects or address changes
  useEffect(() => {
    if (walletAddress && publicClient) {
      refreshBalances();
    }
  }, [walletAddress, publicClient, refreshBalances]);

  // Enhanced wallet disconnection handling with proper cleanup
  useEffect(() => {
    if (!walletAddress) {
      // Clear all state when wallet disconnects
      setBalanceData({
        eth: BigInt(0),
        weth: BigInt(0),
        wethEncrypted: null,
        fheAvailable: false,
        formatted: { eth: '0', weth: '0' }
      });
      setIsSwapping(false);
      setTransactionStatus('idle');
      setError(null);
      setValidationErrors({});
      setIsLoadingBalances(false);
    }
  }, [walletAddress]);

  // Handle network changes and connection issues
  useEffect(() => {
    if (walletAddress && publicClient) {
      // Refresh balances when network or client changes
      refreshBalances();
    }
  }, [publicClient, refreshBalances, walletAddress]);

  // Reset transaction status after success/error
  useEffect(() => {
    if (transactionStatus === 'success' || transactionStatus === 'error') {
      const timer = setTimeout(() => {
        setTransactionStatus('idle');
        if (transactionStatus === 'success') {
          setError(null);
        }
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [transactionStatus]);

  return {
    ethBalance: balanceData.formatted.eth,
    wethBalance: balanceData.formatted.weth,
    encryptedWethBalance: balanceData.wethEncrypted,
    isSwapping,
    swapEthToWeth,
    swapWethToEth,
    refreshBalances,
    error,
    transactionStatus,
    validateBalance,
    validationErrors,
    isLoadingBalances,
    fheAvailable: balanceData.fheAvailable,
    wethDecryptionError: balanceData.wethDecryptionError
  };
};