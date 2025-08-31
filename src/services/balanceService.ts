// Balance service for ETH and WETH using viem with FHE support
import { createPublicClient, http, formatEther, parseEther, type PublicClient, type WalletClient } from 'viem';
import { sepolia } from 'viem/chains';
import { WETH_ABI, WETH_ADDRESS, type EncryptedUint64 } from '../contracts/WETH';
import type { BalanceData } from '../types/swap';
import { FHEError } from '../utils/fhe';
import type { FhevmInstance } from '@zama-fhe/relayer-sdk/web';
import { FheService } from './fheService';

// Create public client for Sepolia testnet
let publicClient: PublicClient | null = null;

const getPublicClient = (): PublicClient => {
  if (!publicClient) {
    publicClient = createPublicClient({
      chain: sepolia,
      transport: http(),
    });
  }
  return publicClient;
};

/**
 * Format balance from wei to readable string with proper decimal handling
 * @param balance - Balance in wei (bigint)
 * @param decimals - Number of decimal places to show (default: 6)
 * @returns Formatted balance string
 */
export const formatBalance = (balance: bigint, decimals: number = 6): string => {
  try {
    const formatted = formatEther(BigInt(balance));
    const num = parseFloat(formatted);
    
    // Handle very small numbers
    if (num === 0) return '0';
    if (num < 0.000001) return '< 0.000001';
    
    // Format with specified decimal places
    return num.toFixed(decimals).replace(/\.?0+$/, '');
  } catch (error) {
    console.error('Error formatting balance:', error);
    return '0';
  }
};

/**
 * Parse user input amount to wei (bigint)
 * @param amount - Amount string from user input
 * @returns Amount in wei or null if invalid
 */
export const parseAmount = (amount: string): bigint | null => {
  try {
    if (!amount || amount.trim() === '') return null;
    
    // Remove any non-numeric characters except decimal point
    const cleanAmount = amount.replace(/[^0-9.]/g, '');
    if (cleanAmount === '' || cleanAmount === '.') return null;
    
    // Check for valid decimal format
    const decimalParts = cleanAmount.split('.');
    if (decimalParts.length > 2) return null; // Multiple decimal points
    if (decimalParts[1] && decimalParts[1].length > 18) return null; // Too many decimals
    
    return parseEther(cleanAmount);
  } catch (error) {
    console.error('Error parsing amount:', error);
    return null;
  }
};

/**
 * Fetch native ETH balance from wallet using viem
 * @param address - Wallet address
 * @param client - Optional client for testing
 * @returns ETH balance in wei or null if error
 */
export const fetchETHBalance = async (
  address: `0x${string}`,
  client?: PublicClient
): Promise<bigint | null> => {
  try {
    if (!address) {
      console.warn('No address provided for ETH balance fetch');
      return null;
    }

    const clientToUse = client || getPublicClient();
    const balance = await clientToUse.getBalance({
      address,
    });

    return balance;
  } catch (error) {
    console.error('Error fetching ETH balance:', error);
    return null;
  }
};

/**
 * Fetch encrypted WETH balance using FHE-enabled contract
 * @param address - Wallet address
 * @param client - Optional client for testing
 * @returns Encrypted WETH balance or null if error
 */
export const fetchEncryptedWETHBalance = async (
  address: `0x${string}`,
  client?: PublicClient
): Promise<EncryptedUint64 | null> => {
  console.log('fetchEncryptedWETHBalance', address);
  try {
    if (!address) {
      console.warn('No address provided for encrypted WETH balance fetch');
      return null;
    }

    const clientToUse = client || getPublicClient();
    const encryptedBalance = await clientToUse.readContract({
      address: WETH_ADDRESS,
      abi: WETH_ABI,
      functionName: 'balanceOf',
      args: [address],
    });
    return encryptedBalance as EncryptedUint64;
  } catch (error) {
    console.error('Error fetching encrypted WETH balance:', error);
    return null;
  }
};

/**
 * Fetch WETH balance with FHE decryption support
 * @param address - Wallet address
 * @param fheInstance - Optional FHE instance for decryption
 * @param client - Client for testing
 * @returns Object with encrypted balance and decrypted balance (if FHE available)
 */
export const fetchWETHBalance = async (
  address: `0x${string}`,
  fheInstance: FhevmInstance,
  client: PublicClient,
  walletClient: WalletClient,
): Promise<{
  encrypted: EncryptedUint64 | null;
  decrypted: bigint;
  error?: string;
}> => {
  try {
    if (!address) {
      console.warn('No address provided for WETH balance fetch');
      return { encrypted: null, decrypted: BigInt(-1), error: 'No address provided' };
    }

    // Fetch encrypted balance
    const encryptedBalance = await fetchEncryptedWETHBalance(address, client);

    if (!encryptedBalance) {
      return { 
        encrypted: null, 
        decrypted: BigInt(-1), 
        error: 'Failed to fetch encrypted balance' 
      };
    }

    // Try to decrypt the balance (works for both FHE and regular deployments)
    let decryptedBalance: bigint = BigInt(0);
    let decryptionError: string | undefined;

    try {
      // For Sepolia deployment, we can always try to process the balance
      // Create a mock FHE instance if none provided
      decryptedBalance = BigInt(await FheService.readContract(
        client,
        walletClient,
        fheInstance,
        'balanceOf'
      ));
    } catch (error) {
      decryptionError = error instanceof FHEError 
        ? error.message 
        : 'Unexpected balance processing error';
      console.warn('Balance processing failed:', decryptionError);
    }

    return {
      encrypted: encryptedBalance,
      decrypted: decryptedBalance,
      error: decryptionError,
    };
  } catch (error) {
    console.error('Error in fetchWETHBalance:', error);
    return { 
      encrypted: null, 
      decrypted: BigInt(-1),
      error: 'Balance fetch failed' 
    };
  }
};

/**
 * Enhanced balance data with FHE support
 */
export interface FHEBalanceData extends BalanceData {
  wethEncrypted: EncryptedUint64 | null;
  wethDecryptionError?: string;
  fheAvailable: boolean;
}

/**
 * Fetch both ETH and WETH balances with FHE support
 * @param address - Wallet address
 * @param fheInstance - Optional FHE instance for decryption
 * @param client - Optional client for testing
 * @returns Enhanced BalanceData object with FHE support
 */
export const fetchBalances = async (
  address: `0x${string}`,
  fheInstance: FhevmInstance,
  client: PublicClient,
  walletClient: WalletClient,
): Promise<FHEBalanceData> => {
  try {
    // Fetch ETH balance and WETH balance concurrently
    const [ethBalance, wethBalanceResult] = await Promise.all([
      fetchETHBalance(address, client),
      fetchWETHBalance(address, fheInstance, client, walletClient),
    ]);

    // Handle null values with fallback to 0
    const ethBalanceValue = ethBalance ?? BigInt(0);
    const wethBalanceValue = wethBalanceResult.decrypted ?? BigInt(0);

    return {
      eth: ethBalanceValue,
      weth: wethBalanceValue,
      wethEncrypted: wethBalanceResult.encrypted,
      wethDecryptionError: wethBalanceResult.error,
      fheAvailable: !!fheInstance && !!wethBalanceResult.encrypted,
      formatted: {
        eth: formatBalance(ethBalanceValue),
        weth: wethBalanceResult.decrypted !== null 
          ? formatBalance(BigInt(wethBalanceValue))
          : '0',
      },
    };
  } catch (error) {
    console.error('Error fetching balances:', error);
    
    // Return fallback data when balance fetch fails
    return {
      eth: BigInt(0),
      weth: BigInt(0),
      wethEncrypted: null,
      wethDecryptionError: 'Balance fetch failed',
      fheAvailable: false,
      formatted: {
        eth: '0',
        weth: '0',
      },
    };
  }
};

/**
 * Validate if user has sufficient balance for a transaction
 * @param userBalance - User's current balance in wei
 * @param requiredAmount - Required amount in wei
 * @returns true if sufficient balance, false otherwise
 */
export const hasSufficientBalance = (userBalance: bigint, requiredAmount: bigint): boolean => {
  return userBalance >= requiredAmount;
};

/**
 * Get balance validation error message
 * @param userBalance - User's current balance in wei
 * @param requiredAmount - Required amount in wei
 * @param tokenType - Type of token ('ETH' or 'WETH')
 * @returns Error message or null if valid
 */
export const getBalanceValidationError = (
  userBalance: bigint,
  requiredAmount: bigint,
  tokenType: 'ETH' | 'WETH'
): string | null => {
  if (!hasSufficientBalance(userBalance, requiredAmount)) {
    const formattedBalance = formatBalance(userBalance);
    const formattedRequired = formatBalance(requiredAmount);
    return `Insufficient ${tokenType} balance. You have ${formattedBalance} ${tokenType} but need ${formattedRequired} ${tokenType}`;
  }
  return null;
};

/**
 * FHE-specific balance validation result
 */
export interface FHEBalanceValidation {
  isValid: boolean;
  error?: string;
  requiresDecryption?: boolean;
  canProceed: boolean;
}

/**
 * Validate encrypted WETH balance for transactions
 * @param encryptedBalance - Encrypted balance from contract
 * @param decryptedBalance - Decrypted balance (if available)
 * @param requiredAmount - Required amount in wei
 * @param fheInstance - FHE instance for operations
 * @returns FHE balance validation result
 */
export const validateEncryptedWETHBalance = async (
  encryptedBalance: EncryptedUint64 | null,
  decryptedBalance: bigint | null,
  requiredAmount: bigint,
  fheInstance?: FhevmInstance | null
): Promise<FHEBalanceValidation> => {
  try {
    // No encrypted balance available
    if (!encryptedBalance) {
      return {
        isValid: false,
        error: 'No WETH balance available',
        canProceed: false,
      };
    }

    // If we have decrypted balance, use standard validation
    if (decryptedBalance !== null) {
      const hasEnough = hasSufficientBalance(decryptedBalance, requiredAmount);
      return {
        isValid: hasEnough,
        error: hasEnough ? undefined : getBalanceValidationError(decryptedBalance, requiredAmount, 'WETH') || undefined,
        canProceed: hasEnough,
      };
    }

    // Balance is encrypted but not decrypted
    if (!fheInstance) {
      return {
        isValid: false,
        error: 'FHE not available for balance verification',
        requiresDecryption: true,
        canProceed: false,
      };
    }

    // For encrypted balances without decryption, we can still proceed
    // The contract will handle the validation during transaction
    return {
      isValid: true,
      requiresDecryption: true,
      canProceed: true,
    };
  } catch (error) {
    console.error('Error validating encrypted WETH balance:', error);
    return {
      isValid: false,
      error: 'Balance validation failed',
      canProceed: false,
    };
  }
};

/**
 * Format encrypted balance for display
 * @param encryptedBalance - Encrypted balance from contract
 * @param decryptedBalance - Decrypted balance (if available)
 * @param showEncryptedIndicator - Whether to show encryption status
 * @returns Formatted balance string
 */
export const formatEncryptedBalance = (
  encryptedBalance: EncryptedUint64 | null,
  decryptedBalance: bigint | null,
  showEncryptedIndicator: boolean = true
): string => {
  try {
    // No balance available
    if (!encryptedBalance) {
      return '0';
    }

    // Decrypted balance available
    if (decryptedBalance !== null) {
      const formatted = formatBalance(decryptedBalance);
      return showEncryptedIndicator ? `${formatted} 🔓` : formatted;
    }

    // Only encrypted balance available
    return showEncryptedIndicator ? 'Encrypted 🔒' : 'Hidden';
  } catch (error) {
    console.error('Error formatting encrypted balance:', error);
    return '0';
  }
};

/**
 * Get FHE-specific error messages for user feedback
 * @param error - Error from FHE operations
 * @param operation - Type of operation that failed
 * @returns User-friendly error message
 */
export const getFHEErrorMessage = (
  error: unknown,
  operation: 'fetch' | 'decrypt' | 'validate' | 'format'
): string => {
  if (error instanceof FHEError) {
    switch (operation) {
      case 'fetch':
        return 'Failed to fetch encrypted balance. Please try again.';
      case 'decrypt':
        return 'Unable to decrypt balance. You may need permission to view this balance.';
      case 'validate':
        return 'Cannot validate encrypted balance. Transaction may still proceed.';
      case 'format':
        return 'Error displaying balance. Please refresh and try again.';
      default:
        return 'FHE operation failed. Please try again.';
    }
  }

  if (error instanceof Error) {
    // Network or contract errors
    if (error.message.includes('network') || error.message.includes('RPC')) {
      return 'Network error. Please check your connection and try again.';
    }
    
    // Contract interaction errors
    if (error.message.includes('contract') || error.message.includes('revert')) {
      return 'Contract interaction failed. Please try again.';
    }
  }

  // Generic fallback
  return `${operation} operation failed. Please try again.`;
};

/**
 * Check if FHE balance operations are available
 * @param fheInstance - FHE instance
 * @param userAddress - User's wallet address
 * @returns Whether FHE operations can be performed
 */
export const isFHEBalanceOperationAvailable = (
  fheInstance: FhevmInstance | null | undefined,
  userAddress: `0x${string}` | null | undefined
): boolean => {
  return !!(fheInstance && userAddress);
};

/**
 * Enhanced balance validation for FHE-enabled transactions
 * @param balanceData - FHE balance data
 * @param requiredAmount - Required amount in wei
 * @param tokenType - Type of token
 * @param fheInstance - FHE instance
 * @returns Comprehensive validation result
 */
export const validateFHETransaction = async (
  balanceData: FHEBalanceData,
  requiredAmount: bigint,
  tokenType: 'ETH' | 'WETH',
  fheInstance?: FhevmInstance | null
): Promise<FHEBalanceValidation> => {
  try {
    if (tokenType === 'ETH') {
      // Standard ETH validation
      const hasEnough = hasSufficientBalance(balanceData.eth, requiredAmount);
      return {
        isValid: hasEnough,
        error: hasEnough ? undefined : getBalanceValidationError(balanceData.eth, requiredAmount, 'ETH') || undefined,
        canProceed: hasEnough,
      };
    }

    // WETH validation with FHE support
    return await validateEncryptedWETHBalance(
      balanceData.wethEncrypted,
      balanceData.weth,
      requiredAmount,
      fheInstance
    );
  } catch (error) {
    console.error('Error in FHE transaction validation:', error);
    return {
      isValid: false,
      error: getFHEErrorMessage(error, 'validate'),
      canProceed: false,
    };
  }
};